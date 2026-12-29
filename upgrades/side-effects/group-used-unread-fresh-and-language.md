# Side-Effects Review — Group: done means used, unread lines in Chats, fresh notes for agents, Catch me up in your language

**Version / slug:** `group-used-unread-fresh-and-language`

**Change class:** correction — corrects: observed: on 28 December 2026 several changes to pages and messages counted as done although no use of them was written down, a chat told how many messages were new but not where they begin, many agents were handed no summary, or an old one, of what they were working on after their conversation was shortened, and Catch me up answered English messages in Spanish or Russian — surface: the review that decides when a request of a person is done, the conversation history in web Chats, the recovery text an agent gets after its conversation was shortened and the text that the button Catch me up shows in a conversation

1. **Harm, one per member:** (1) The landing of a change counts as proof that a request is done, also for a page or a message people see. Several requests were closed that way with no word that anybody had used the thing. If it does not work, the person who asked is the first to find out. (2) A count tells a person how many messages are new, but not where they begin, so it can be hard to find where to start reading. (3) After a conversation was shortened, many agents got no summary of their recent work, or one that was hours old and did not name the work. (4) Seven of ten summaries of English conversations came back in a language nobody had written in, and a tomorrow in an older message was told as if it were still ahead.
2. **Smallest change:** (1) For a pull request that changed something people see, the landing is no proof. The changed files decide, by the list of screens that exists already, plus the chat channels. LIVE: on with the installation. (2) Chats keeps the read position when a conversation is opened and draws a divider above the first unread message for that visit. LIVE: on with the installation. (3) An agent whose last update is half an hour old is updated in the middle of its work, from an allowance of its own and with its own last three texts. LIVE: on with the installation, for each running agent from its next update on. (4) Other words for the model, the day of each message beside its text, and one pattern that takes the name of the language off the answer. LIVE: on with the installation.
3. **Left out:** (1) Work inside closes by its landing as before. What is done already stays done. No message or card is new, and nobody asks the person to try anything. (2) The existing requests, notifications and read receipts. New arrivals leave the divider in place. (3) Phases that are already lost do not come back, and when a conversation is shortened stays as it is. (4) Which messages are summarized, which subscription answers, the limits and what the page says when there is no summary.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A landed change to something people see closes a request only when a use of it is named | group-used-unread-fresh-and-language.md | upgrades/side-effects/used-unread-fresh-and-language.eli16.md |
| A chat in the console now shows a line above the first message you have not read | group-used-unread-fresh-and-language.md | upgrades/side-effects/used-unread-fresh-and-language.eli16.md |
| After a long conversation is shortened your agent goes on with the work it was doing | group-used-unread-fresh-and-language.md | upgrades/side-effects/used-unread-fresh-and-language.eli16.md |
| Catch me up uses the language of the messages and gives dates | group-used-unread-fresh-and-language.md | upgrades/side-effects/used-unread-fresh-and-language.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps a request open until somebody used the result, one marks the first unread message, one gives a busy agent a fresh note of its work, and one makes Catch me up answer in the language of the messages, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the review a revert does. For the divider a revert does. For the note a revert does. For Catch me up a revert does.

## Side-effects questions

1. **Over-block:** A request stays open although the page works, until an agent has opened it. If a computer replies late and a gap remains in the history, the divider stays hidden until the place can be verified. A busy agent is read at most once in half an hour because of this rule. A summary that itself begins with the word Language and a colon loses that word.
2. **Under-block:** Whoever names a page without really using it closes the request. When the server has no unread count, the saved position may put the divider above a message of the reader. A summary can still miss the last half hour before a shortening; it carries its time. The days are those of the computer the agent runs on; close to midnight they can differ from the phone by one.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** It can keep a request open and cannot close one. The page uses the existing read position of the signed-in reader and no other. None is added; text of the agent still starts no purpose, phase or decision. None is added. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If GitHub does not show the changed files, an opened proof closes nothing in that round and is tried again in the next one. The existing jump to the first new message uses the same place. If an update fails, the old summary stays with its time on it, and the next try waits the usual interval. If the model names only a language, the page says that no summary is available, and a new tap asks again.
6. **External surfaces:** The list of open requests that agents read, and the daily review; The conversation page of the console shows one line more; The text an agent reads after a shortening, and the page of the layer status, which counts these updates apart; The text behind the button Catch me up.
7. **Multi-machine posture:** The review runs on one machine at a time, as before. Messages from another machine count for the place of the divider, and a gap in the history hides it. The update reads the session file on the machine where the agent runs, and each server counts its own allowance. The machine that shows the conversation writes the summary; nothing new is sent between machines.
8. **Rollback cost:** revert the commit, or one member's files. No stored data changes; requests that stayed open are looked at again in the next review. The divider disappears; no stored data changes. Summaries written meanwhile stay valid for the older code. The old words come back; nothing is stored on disk.

## Framework generality

The review runs in the server and is the same for every framework. The page shows conversations the same way, whatever engine answers. The same update reads the session files of Claude Code and Codex. Whichever signed-in subscription answers gets the same words.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The review of requests, on 28 December 2026: exactly the six planned cases fail without the change, and all pass with it.
- The divider in Chats, on 28 December 2026: exactly the eight planned cases fail without the change, and all pass with it.
- The note of a busy agent, on 28 December 2026: exactly the five planned cases fail without the change, and all pass with it.
- Catch me up, on 28 December 2026: exactly the two planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

No page changes. One line in the history of a chat. No page changes its wording. No page changes; only the text of the summary does.

## 6c. Delight the user

You see at once where to read on and what you missed, and your agent still knows what it was doing.

The pictures come from a real browser with invented content.

A chat with two unread messages, 1280 points wide:

- Before: upgrades/side-effects/shots/first-unread-message/before-1280-middle.png
- After: upgrades/side-effects/shots/first-unread-message/after-1280-middle.png

The same chat, 390 points wide:

- Before: upgrades/side-effects/shots/first-unread-message/before-390-middle.png
- After: upgrades/side-effects/shots/first-unread-message/after-390-middle.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The review runs as often as before and closes less. No request, timer or retry is added. At most one update in half an hour for an agent that never pauses, inside a daily allowance. It is still one call for one tap, with the same time limit.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The list of screens stood in the commit check and is used here too. The jump to the first new message existed; the place itself was not marked. The update existed and waited for a pause; no new timer and no new store. The button and the call existed; the words asked for a summary in their language and were misread.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the review of requests; one run for the divider in Chats; one run for the note of a busy agent; one run for Catch me up), every run completed; every point is answered in the member's record: One completed run for the review of requests on 28 December 2026 with four possible points, all are answered in its record, One completed run for the divider on 28 December 2026 with three possible points, all are answered in its record, One completed run for the note of a busy agent on 28 December 2026 with six possible points, all are answered in its record, One completed run for Catch me up on 28 December 2026 with five points, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/first-unread-message/before-1280-middle.png, upgrades/side-effects/shots/first-unread-message/after-1280-middle.png, upgrades/side-effects/shots/first-unread-message/before-390-middle.png, upgrades/side-effects/shots/first-unread-message/after-390-middle.png. Before, the chat says 2 new since your last visit and shows four messages without a mark. Now one line with the words Unread messages stands between the second and the third message, above the first of the two new ones. Everything else is the same, and nothing is cut off at either width.

## Member: A landed change to a screen counts as done only after somebody has used it

- **Harm:** a request is done when somebody who did not do the work opened a proof of every part. "The pull request landed" counts as such a proof, also for a page or a message people see. A read of the finished requests on 28 December 2026 found several closed that way, with no word that anybody had used the thing. If it does not work, the person who asked is the first to find out.
- **Smallest change:** for a pull request that changed something people see, "it landed" is no proof. The changed files decide, by the list of screens that exists already, plus the chat channels. A named page or message is a proof as before.
- **Left out on purpose:** work inside closes by its landing as before. What is done already stays done. No question of a model changes, no message or card is new, and nobody asks the person to try anything.

### Summary of the change

The review asks once for each landed pull request which files it changed. If one of them is seen by people, the landing alone closes nothing. The list of screens stands in LiveTestGate.ts and is held equal to the one of the commit check by a test.

### Decision-point inventory

One, by a fixed rule: does a changed file lie on the list of screens or in the chat channels? Whether a request is done is judged by the same model with the same question as before; only "done" is missing among its answers while nobody has used the change.

### 1. Over-block

A request can stay open longer than before, until an agent has used the thing. It is not lost: it stays in the list of open requests and with the session that owns it.

### 2. Under-block

A surface that is on neither list, for example a text for the command line, still closes by its landing. A reader who names a page without using it is not noticed.

### 3. Level-of-abstraction fit

Simplest sound route: the review that decides already when a request is done.

### Framework generality

The review runs in the server. It is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

It can keep a request open. It cannot close one, stop a session, or refuse a change. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The opened proofs, the releases and the documents are read as before. Another outcome that can close a request, such as an answered question, leaves the judge its choice; the title of a document or a count on a page never does.

### 6. External surfaces

The list of open requests that agents read, and the daily review.

### 7. Multi-machine posture

The review runs on one machine at a time, as before. Which files a pull request changed is kept in memory only. The new sentence for agents reaches installed ones with the update, through the step that already refreshes this note.

### 8. Rollback cost

Revert the commit. No stored data changes; requests that stayed open are looked at again in the next review.

### Conclusion

With invented requests, a landed change to a screen closes nothing until a page or a message is named. It was seen on 28 December 2026 in a read of the finished requests. The review reads the changed files of a landed pull request once and remembers the answer until the server restarts.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The request closes as soon as a page or a message is named as the proof, or when the person confirms it.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts, tests/unit/delight-the-user-gate.test.ts. It was seen on 28 December 2026 in a read of the finished requests. The review reads the changed files of a landed pull request once and remembers the answer until the server restarts.

### Seen before

- **Searched:** the review of requests, its reads, the gate for live tests, the commit check that asks for pictures, and open pull requests on the same files.
- **Found:** the gate for live tests is asked only when a long run says its goal is met; requests close somewhere else. The list of screens stood in the commit check.
- **Reused:** that list, the way GitHub is read already, and the file of opened proofs.
- **Not a repeat:** main closes such a request; six cases fail without this change.
- **Honest limit:** shown with invented requests. A reader who opens a page without really using it is not noticed.

### Constitution check

One completed run on 28 December 2026 at 14:09 Pacific, 113 standards, four possible points, all four answered.

- **Is a named page a proof that somebody used it (Verify the State, Not Its Symbol)?** Not a complete one, and the record says so. Before this change nothing at all was asked for. Now a session has to open the page or the message and write down which one it was, and that line can be checked by anybody.
- **May a visible change outside the two lists close by its landing (Live-User-Channel Proof Before Done)?** It still can, as before. The lists are the ones the commit check already uses for pages, plus the chat channels. A text for the command line is named as a limit; the rule that a feature is proven in its real channel stays as it is.
- **Can the fixed list hold back work that changed nothing visible (Judgment Within Floors)?** Yes, when a listed file was only tidied up. Then an agent opens the page once and names it. The other side would be to believe a request done that nobody has looked at.
- **Was the reviewer independent (Iterative Audit to Convergence)?** The reviewer had written an earlier form of the idea, and the review says so. The code, the cases and the record come from somebody else, and a third session reads the finished package.

### Second-pass review

**Reviewer:** Constitutional Alignment, a session that wrote the first form of the change, but not this version of the code, the cases or this record, read it on 28 December 2026.

**Verdict:** PASS

1. The first reading found a false word: a released change nobody had used was called "not live yet". It is live. It is shown as in progress now, also when the judge says otherwise or cannot be asked. A case holds that.
2. The change was then laid on another one that keeps the title of a document from closing a request. A document beside a released screen therefore no longer opens the way to "done"; an answered question still does. That difference was read again. PASS.
3. Requests that are done stay done, until the person says something new.
4. When GitHub does not show which files a change touched, an opened proof closes nothing in that round.
5. Nobody asks the person to try anything, and no message or card is new.
6. Six planned cases fail without the change.

Tier 1. Runtime file: src/core/LiveTestGate.ts, src/intentAlignment/IntentReads.ts, src/intentAlignment/IntentReview.ts, src/data/awareness/user-intent-alignment.md, docs/specs/user-intent-alignment.eli16.md. Test file: tests/unit/intent-alignment-review.test.ts, tests/unit/delight-the-user-gate.test.ts.

- **Harm removed.** A request is done when somebody who did not do the work opened a proof of every part. "The pull request landed" counts as such a proof, also for a page or a message people see. A read of the finished requests on 28 December 2026 found several closed that way, with no word that anybody had used the thing. If it does not work, the person who asked is the first to find out.
- **Smallest change.** For a pull request that changed something people see, "it landed" is no proof. The changed files decide, by the list of screens that exists already, plus the chat channels. A named page or message is a proof as before.
- **Left out on purpose.** Work inside closes by its landing as before. What is done already stays done. No question of a model changes, no message or card is new, and nobody asks the person to try anything.
- **Over-block and under-block.** Over-block: a request stays open although the page works, until an agent has opened it. Under-block: whoever names a page without really using it closes the request.
- **Failure.** If GitHub does not show the changed files, an opened proof closes nothing in that round and is tried again in the next one. The judge then decides as before. An installation without GitHub works as before.
- **Does the server wait?** No.
- **Layer and authority.** It can keep a request open. It cannot close one, stop a session, or refuse a change. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The review runs on one machine at a time, as before. Which files a pull request changed is kept in memory only. The new sentence for agents reaches installed ones with the update, through the step that already refreshes this note.
- **External surfaces.** The list of open requests that agents read, and the daily review.
- **Rollback.** Revert the commit. No stored data changes; requests that stayed open are looked at again in the next review.
- LIVE: on with the installation.

### Seen before

- **Searched:** the review of requests, its reads, the gate for live tests, the commit check that asks for pictures, and open pull requests on the same files.
- **Found:** the gate for live tests is asked only when a long run says its goal is met; requests close somewhere else. The list of screens stood in the commit check.
- **Reused:** that list, the way GitHub is read already, and the file of opened proofs.
- **Not a repeat:** main closes such a request; six cases fail without this change.
- **Honest limit:** shown with invented requests. A reader who opens a page without really using it is not noticed.

### Constitution check

One completed run on 28 December 2026 at 14:09 Pacific, 113 standards, four possible points, all four answered.

- **Is a named page a proof that somebody used it (Verify the State, Not Its Symbol)?** Not a complete one, and the record says so. Before this change nothing at all was asked for. Now a session has to open the page or the message and write down which one it was, and that line can be checked by anybody.
- **May a visible change outside the two lists close by its landing (Live-User-Channel Proof Before Done)?** It still can, as before. The lists are the ones the commit check already uses for pages, plus the chat channels. A text for the command line is named as a limit; the rule that a feature is proven in its real channel stays as it is.
- **Can the fixed list hold back work that changed nothing visible (Judgment Within Floors)?** Yes, when a listed file was only tidied up. Then an agent opens the page once and names it. The other side would be to believe a request done that nobody has looked at.
- **Was the reviewer independent (Iterative Audit to Convergence)?** The reviewer had written an earlier form of the idea, and the review says so. The code, the cases and the record come from somebody else, and a third session reads the finished package.

### Framework generality

The review runs in the server. It is the same for claude-code, codex-cli, gemini-cli or another framework.

## Member: Find the first unread message in Chats

- **Harm:** A count told you how many messages were new, but it could be hard to find where to start reading.
- **Smallest change:** Chats saves your read position when you open a conversation and draws a divider above the first unread message for that visit.
- **Left out on purpose:** The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place.

### Summary of the change

Chats saves your read position when you open a conversation and draws a divider above the first unread message for that visit.

### Decision-point inventory

- Chats saves your read position when you open a conversation and draws a divider above the first unread message for that visit.
- The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place.

### 1. Over-block

If a computer replies late and a gap remains in the history, the divider stays hidden until the boundary can be verified. When the server has no unread count, the saved position may put the divider above your own message.

### 2. Under-block

The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place.

### 3. Level-of-abstraction fit

Simplest sound route: Chats saves your read position when you open a conversation and draws a divider above the first unread message for that visit.

### Framework generality

The conversation history in web chats.

### 4. Signal and authority

The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place.

### 6. External surfaces

Look for “Unread messages” when you open a chat. If the first new message is farther back, choose Earlier messages to load that part of the conversation.

### 6b. Operator-surface quality

People opening Chats first see "Unread messages" above the first unread message. If the older part has not loaded, choose "Earlier messages" to bring it into view. The marker is text, so its meaning does not depend on color.

### 6c. Delight the user

The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place. With four invented messages and three alternating opens per version, the median time until all four appeared was 35 ms in both versions at 390 pixels and went from 39 to 40 ms at 1280 pixels. This small sample measures rendering with simulated replies.

Before: upgrades/side-effects/shots/first-unread-message/before-390-middle.png

After: upgrades/side-effects/shots/first-unread-message/after-390-middle.png

Before: upgrades/side-effects/shots/first-unread-message/before-1280-middle.png

After: upgrades/side-effects/shots/first-unread-message/after-1280-middle.png

### 7. Multi-machine posture

If a computer replies late and a gap remains in the history, the divider stays hidden until the boundary can be verified. When the server has no unread count, the saved position may put the divider above your own message.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Look for “Unread messages” when you open a chat. If the first new message is farther back, choose Earlier messages to load that part of the conversation. With four invented messages and three alternating opens per version, the median time until all four appeared was 35 ms in both versions at 390 pixels and went from 39 to 40 ms at 1280 pixels. This small sample measures rendering with simulated replies.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place.

### Evidence pointers

tests/e2e/dashboard-read-markers-alive.test.ts, tests/integration/mobile-unread-messages.test.ts, tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-chats-visible-read.test.ts. With four invented messages and three alternating opens per version, the median time until all four appeared was 35 ms in both versions at 390 pixels and went from 39 to 40 ms at 1280 pixels. This small sample measures rendering with simulated replies.

### Seen before

A count told you how many messages were new, but it could be hard to find where to start reading.

### Constitution check

The review checked 113 standards and raised three points.

The marker represents the first server position after the recorded read boundary. It does not establish who wrote the next message or whether a person saw it. When a count is unavailable this can include a message sent by the reader. The existing jump action uses the same boundary. A zero count suppresses the divider.

Team posture. The browser uses the existing read position of the signed-in reader. It holds the opening position in memory for this visit only. No new stored position, cross-reader access or record of message text is introduced.

Simplest robust route. Start with the opening position before reporting a read. Require continuous history up to that position and discard incomplete ranges. Finish when the first unread row is found or the start is reached. No additional request, timer or retry is introduced.

### Second-pass review

**Reviewer:** Claude Builder Four

**Verdict:** PASS on the code. Dashboard Makeover opened the screenshots and passed the visual and timing checks.

Claude Builder Four reviewed the code and tried late replies with four read positions. Dashboard Makeover opened the pictures at both widths and measured the opening times. The inspected version d93b25ef and 3774173b have identical changed paths and added and removed lines. No affected file changed between their bases.
Four cases cannot run on the old version because firstUnreadId is new. Four other cases fail on their assertions against the existing Chats page. Only those four demonstrate the missing divider.

Dashboard Makeover compared before-390-middle.png with after-390-middle.png and before-1280-middle.png with after-1280-middle.png. At both widths one divider marked the first unread message. When only the final message was loaded there was no divider. Loading earlier history placed it above the correct message.

Tier 1. Runtime file: dashboard/console/chats.js, chats-model.js and console.css. Test file: tests/e2e/dashboard-read-markers-alive.test.ts, tests/integration/mobile-unread-messages.test.ts, tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-chats-visible-read.test.ts.

- **Harm removed.** A count told you how many messages were new, but it could be hard to find where to start reading.
- **Smallest change.** Chats saves your read position when you open a conversation and draws a divider above the first unread message for that visit.
- **Left out on purpose.** The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place.
- **Over-block and under-block.** If a computer replies late and a gap remains in the history, the divider stays hidden until the boundary can be verified. When the server has no unread count, the saved position may put the divider above your own message.
- **Failure.** If a computer replies late and a gap remains in the history, the divider stays hidden until the boundary can be verified. When the server has no unread count, the saved position may put the divider above your own message.
- **Does the server wait?** The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place.
- **Layer and authority.** The existing requests, notifications and read receipts stay the same. New arrivals leave the divider in place. See docs/signal-vs-authority.md.
- **Multi-machine posture.** If a computer replies late and a gap remains in the history, the divider stays hidden until the boundary can be verified. When the server has no unread count, the saved position may put the divider above your own message.
- **External surfaces.** Look for “Unread messages” when you open a chat. If the first new message is farther back, choose Earlier messages to load that part of the conversation.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: The conversation history in web chats uses this change after the next update.

### Seen before

A count told you how many messages were new, but it could be hard to find where to start reading.

### Constitution check

The review checked 113 standards and raised three points.

The marker represents the first server position after the recorded read boundary. It does not establish who wrote the next message or whether a person saw it. When a count is unavailable this can include a message sent by the reader. The existing jump action uses the same boundary. A zero count suppresses the divider.

Team posture. The browser uses the existing read position of the signed-in reader. It holds the opening position in memory for this visit only. No new stored position, cross-reader access or record of message text is introduced.

Simplest robust route. Start with the opening position before reporting a read. Require continuous history up to that position and discard incomplete ranges. Finish when the first unread row is found or the start is reached. No additional request, timer or retry is introduced.

### Framework generality

The conversation history in web chats.

## Member: A busy agent keeps a fresh note of its recent work

- **Harm:** after a conversation was shortened, many agents got no summary of their recent work, or one that was hours old. The update waited until the agent paused, and busy agents hardly ever pause. It also shared one daily token allowance with the summaries of older chapters, which used it up soon after a start of the server. And where the owner had written, the summary was made from tool results alone and did not name the work.
- **Smallest change:** an agent whose last update is three intervals old (30 minutes) is updated in the middle of its work. The update has its own allowance. It always reads the agent's own last three texts, scrubbed and cut. And the messages of the agent no longer push out the message with which the owner began a phase.
- **Left out on purpose:** restoring phases that are already lost: they do not come back; the next clear change of subject by the owner starts a new one. Also left out: any change to when a conversation is shortened.

### Summary of the change

Tier 1. LayerTicker.one skips the idle probe once lastTickAt is TICK_OVERDUE_INTERVALS base intervals old; tickDue (growth and interval) is asked first, as before. startTicker gives the ticker a TopicLayerBudget of its own with the default limits. The ownWords switch of the ticker is removed and buildTickDigest always gets it. buildExtractorPrompt adds the rule to name the work for every awareness-only update. recordArcEvent keeps the newest agent event of a turn and drops whole turns; when the first message of an implicit phase is dropped, the second goes with it, so the phase is frozen as older history.

### Decision-point inventory

None. Whether an update is due follows from the clock and the size of the session file; which entries stay follows from who spoke and in which turn.

### 1. Over-block

Nothing new is refused.

### 2. Under-block

A summary written in the middle of the work can describe an unfinished step. It carries its time and says that it is derived.

### 3. Level-of-abstraction fit

Simplest sound route: the ticker is the only place that decides when a session is read; the record of phases is the only place that decides which entries stay.

### Framework generality

claude-code and codex-cli alike: the same update reads the session files of both.

### 4. Signal and authority

No permission changes. Agent text still cannot start a purpose, a phase, a ledger entry or a decision. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The model that writes the summary is the same as before and decides nothing. It is called more often: at most once in three intervals for an agent that is always busy, within the own daily allowance.

### 5. Interactions

Entries of a fold are still left out before the text is read, also while the fold is open. The agent's words still cannot start a purpose, a phase, a decision or a ledger entry.

### 6. External surfaces

The text an agent reads after a shortening. The page of the layer status counts these updates apart from the shared allowance now, so its share of the shared allowance no longer holds them. No route changes.

### 7. Multi-machine posture

Machine-local, as before: the update reads the session file on the machine where the agent runs, and each server counts its own allowance. Where the summary goes afterwards does not change: one with a purpose is shared as before, a note without one stays.

### 8. Rollback cost

Revert the commit. No migration or state repair. Summaries written meanwhile stay valid for the older code.

### Conclusion

The update now reaches the agents that work most, and a phase the owner began is not pushed out by the agent. Whether they are handed a fresh summary after a shortening is measured after the installation, on the date named above. Tried on real conversations with a small model, nothing written: before, the summaries described the sample of tool results; with this change each names the work in hand and where it stands. That is the judgment of the author, and it does not show the way through a running server. That proof has a date: on 31 December 2026 another session reads ten live summaries drawn by lot, and the share of agents that were handed a fresh one is read on the project page. If it misses its aim, this change has not done its work.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. The existing one-minute pass reads a busy session at most once in three intervals, and the own daily allowance bounds the calls.

### Evidence pointers

tests/unit/context-layer-cadence.test.ts, tests/unit/TopicIntent-extractor.test.ts, tests/unit/TopicAwareness.test.ts. Tried on real conversations with a small model, nothing written: before, the summaries described the sample of tool results; with this change each names the work in hand and where it stands. That is the judgment of the author, and it does not show the way through a running server. That proof has a date: on 31 December 2026 another session reads ten live summaries drawn by lot, and the share of agents that were handed a fresh one is read on the project page. If it misses its aim, this change has not done its work.

### Seen before

- **Searched:** the writers and readers of the recent-work layer, the shared token allowance and the phase rules, and earlier changes to them.
- **Found:** the update already knew how to read a session that is still running; only the wait for a pause and the shared allowance kept it away. The own last texts were read only where no purpose existed.
- **Differs:** no new timer, no new store and no new kind of summary; the existing update reaches the agents it missed.

### Constitution check

One completed run, 113 standards, six possible points. Two changed the text, none the code.

- **Is half an hour the right limit?** It is chosen, not derived. It holds only for an agent that is never seen idle; all others keep the shorter interval. Such an agent had no update at all before. A summary can still miss the last half hour before a shortening, and it carries its time so that the reader sees it. The calls of the first full day are measured; if the allowance leaves room, the limit can be shorter.
- **Are three texts enough?** They are an addition; before, an update in a conversation with a purpose had none of them. The earlier summary goes along as well, so work that goes on stays in view, and the text for the model says how many of the tool results were sampled. In the record of phases nothing is lost by keeping the newest agent entry of a turn: only the owner's entries begin a phase, and a phase is described from the newest entry alone.
- **Why does a note without a purpose stay on its machine?** This change does not touch that. Of two copies the newest wins, so such a note would cover a summary with a purpose from another machine.
- **Is it proven in a running server?** Not yet. The text now says so, and no longer claims the effect.
- **Is the later reading tracked?** Yes, with a date, 31 December 2026, and an open commitment in the project's record. The text now names the date.
- **Who may see the agent's texts?** The same as before. The summary keeps the audience of its conversation. The texts are messages and notes of the agent in that conversation; passwords and keys are taken out before they are cut.

### Second-pass review

**Reviewer:** Claude Builder Four, independent of the author.

**Verdict:** PASS on the code of the whole change, on 02fc9973 (red 24ce1780); the same lines stand on the issued base. The reading found the most important part: agent entries pushed out the message with which the owner began a phase, and a phase begun in two messages needed a rule of its own. Both are repaired here with cases. The reader also tried the last version with invented random conversations: no phase was lost.

Before that, the design was reviewed by Opus 5.6, which asked that the case for Codex keep testing the idle probe. It does.

Tier 1. Runtime file: src/monitoring/contextLayers/layerTicker.ts, src/monitoring/contextLayers/layerCaptureWiring.ts, src/monitoring/contextLayers/layerCadence.ts, src/core/TopicIntentExtractor.ts, src/core/TopicAwareness.ts. Test file: tests/unit/context-layer-cadence.test.ts, tests/unit/TopicIntent-extractor.test.ts, tests/unit/TopicAwareness.test.ts.

- **Harm removed.** After a conversation was shortened, many agents got no summary of their recent work, or one that was hours old. The update waited until the agent paused, and busy agents hardly ever pause. It also shared one daily token allowance with the summaries of older chapters, which used it up soon after a start of the server. And where the owner had written, the summary was made from tool results alone and did not name the work.
- **Smallest change.** An agent whose last update is three intervals old (30 minutes) is updated in the middle of its work. The update has its own allowance. It always reads the agent's own last three texts, scrubbed and cut. And the messages of the agent no longer push out the message with which the owner began a phase.
- **Left out on purpose.** Restoring phases that are already lost: they do not come back; the next clear change of subject by the owner starts a new one. Also left out: any change to when a conversation is shortened.
- **Over-block and under-block.** An agent that is idle is updated as before. One that works is read at most once in three intervals because of this rule.
- **Failure.** If an update fails, the old summary stays with its time on it, and the next try waits the usual interval; a busy agent then waits up to three intervals. If the own allowance is used up, updates stop until the oldest part is a day old or the server starts again, and the status counts each refusal.
- **Does the server wait?** No. The update runs in the background as before, one session after the other.
- **Layer and authority.** No permission changes. Agent text still cannot start a purpose, a phase, a ledger entry or a decision. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local, as before: the update reads the session file on the machine where the agent runs, and each server counts its own allowance. Where the summary goes afterwards does not change: one with a purpose is shared as before, a note without one stays.
- **External surfaces.** The text an agent reads after a shortening. The page of the layer status counts these updates apart from the shared allowance now, so its share of the shared allowance no longer holds them. No route changes.
- **Rollback.** Revert the commit. No migration or state repair. Summaries written meanwhile stay valid for the older code.
- LIVE: on with the installation; each running agent has it from its next update on

### Seen before

- **Searched:** the writers and readers of the recent-work layer, the shared token allowance and the phase rules, and earlier changes to them.
- **Found:** the update already knew how to read a session that is still running; only the wait for a pause and the shared allowance kept it away. The own last texts were read only where no purpose existed.
- **Differs:** no new timer, no new store and no new kind of summary; the existing update reaches the agents it missed.

### Constitution check

One completed run, 113 standards, six possible points. Two changed the text, none the code.

- **Is half an hour the right limit?** It is chosen, not derived. It holds only for an agent that is never seen idle; all others keep the shorter interval. Such an agent had no update at all before. A summary can still miss the last half hour before a shortening, and it carries its time so that the reader sees it. The calls of the first full day are measured; if the allowance leaves room, the limit can be shorter.
- **Are three texts enough?** They are an addition; before, an update in a conversation with a purpose had none of them. The earlier summary goes along as well, so work that goes on stays in view, and the text for the model says how many of the tool results were sampled. In the record of phases nothing is lost by keeping the newest agent entry of a turn: only the owner's entries begin a phase, and a phase is described from the newest entry alone.
- **Why does a note without a purpose stay on its machine?** This change does not touch that. Of two copies the newest wins, so such a note would cover a summary with a purpose from another machine.
- **Is it proven in a running server?** Not yet. The text now says so, and no longer claims the effect.
- **Is the later reading tracked?** Yes, with a date, 31 December 2026, and an open commitment in the project's record. The text now names the date.
- **Who may see the agent's texts?** The same as before. The summary keeps the audience of its conversation. The texts are messages and notes of the agent in that conversation; passwords and keys are taken out before they are cut.

### Framework generality

claude-code and codex-cli alike: the same update reads the session files of both.

## Member: Catch me up answers in the language of the messages

- **Harm:** the summary came back in a language the messages were not written in. Seen on 28 December 2026 in seven of ten summaries of English conversations. The words asked for a summary “in their language”, and a small model often misread that. A second fault was found while the first was repaired: the model did not know when a message was sent, so “tomorrow” in a message of yesterday was told as if it meant the day after today.
- **Smallest change:** other words for the model, the day of each message beside its text, and one pattern that takes the name of the language off the answer. No new call, address, setting or service.
- **Left out on purpose:** which messages are summarized, which subscription answers, the time limit, the daily limit and what the page says when there is no summary.

### Summary of the change

InboxCatchUp gives the model each message with the day it was sent, names today, asks for the name of the language first, and takes that name off the answer. The day is part of the key under which an answer is kept for a short time, because “still ahead” is a different thing tomorrow.

### Decision-point inventory

None. The model writes a text; it decides nothing and no code acts on it.

### 1. Over-block

If a summary itself began with the word “Language:”, that word and the next one would be missing. That can only happen when the model leaves out the name of the language it was asked for.

### 2. Under-block

If the model names the language in another form, for example without the word “Language”, that line stays visible in front of the summary. The summary itself is right then.

### 3. Level-of-abstraction fit

Simplest sound route: the one place where the words for this summary are written, so the console and every other page that asks for it follow by themselves.

### Framework generality

A person who comes back to a conversation can tap Catch me up. The agent then writes two or three sentences about the messages they have not read. Whichever signed-in subscription answers gets the same words.

### 4. Signal and authority

None is added. The change allows nothing and blocks nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

A model writes the summary, as before: the small model of a signed-in subscription, one call for one tap. No call is added, and nothing is decided by its answer.

### 5. Interactions

The scrubber that takes secrets out still runs over each message before the model sees it, and over the answer. The limits of tokens and time are the same.

### 6. External surfaces

The text behind the button Catch me up. The address, the fields of the answer and the messages that are read stay the same.

### 7. Multi-machine posture

The machine that shows the conversation writes the summary. Nothing new is sent between machines. The days are those of the computer the agent runs on, not of the phone of the reader; close to midnight the two can differ by one day.

### 8. Rollback cost

Reverting the commit brings back the old words. Nothing is stored on disk, so nothing is left over.

### Conclusion

A model does what the words say. Naming the language and the day is simpler than hoping that it guesses them. To be looked at after the installation: the same ten conversations are summarized twice on the installed version. All must come back in the language of their messages, and no day may be wrong.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The summary starts nothing. Each tap is at most one call, as before.

### Evidence pointers

tests/integration/context-layer-chunks.test.ts. To be looked at after the installation: the same ten conversations are summarized twice on the installed version. All must come back in the language of their messages, and no day may be wrong.

### Seen before

- **What one sees:** the summary is in the language of the messages. If they mix languages, it is in the one most of them use.
- **Days are written as dates.** “Tomorrow” in an older message becomes the date it meant.
- **A next step that is still ahead** comes in the last sentence. The session that found the fault asked for that, because it is what one looks for after an absence.
- **The summary has at most 80 words.** The page takes 800 characters; a longer one would be refused.
- **If the messages say too little,** the page says that no summary is available, as before.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **Why 80 words, when the page takes 800 characters.** The limit is there for the reader and for the page. The button promises two or three sentences. An answer over 800 characters is refused whole, and a model cannot count its characters. With 80 words the longest answer in 80 tries had 615 characters. A model that gets the 800 characters as its limit would sometimes go over it, and then the person reads nothing.
- **The pattern could take off something that belongs to the summary.** Only a text that begins with “Language:” is touched, and the model has just been asked to begin exactly like that. If it leaves the name out, nothing is taken off. A real summary that begins with this word is thinkable; it would lose one word, not the summary.
- **The day of the computer.** The conversation list shows times, and the summary says dates, so two computers in two time zones can differ by one day around midnight. The words of the messages themselves are not changed. The paper names this limit. The address does not carry the time zone of the reader today, and a new field for that is more than this repair needs.
- **The look after the installation** has an owner and a place: another session, the one that found the fault, asks the installed version twice for the same ten conversations, and the look stands on the list of owed looks. The words themselves were tried before, not only planned.
- **Why the simple instruction is not enough.** It was tried first. “Write in the same language as the messages” still gave another language in 3 of 40 tries on real conversations, “do not translate” in 6 of 40. With no word about the language at all, most Spanish, German and French messages came back in English. Only when the model names the language first was the language right in every try that gave a summary. That line has to be taken off again, and that is the pattern.

### Second-pass review

**Reviewer:** echo-claude-builder-four, not the author
**Verdict:** CODE PASS on 28 December 2026, by reading; read on 45f01043163d523425ff6e7bf30c14ed35592ff2

- It is still one call with the same limits. Only a name of a language that begins the answer is taken off.
- A language without a summary, and a language followed by UNKNOWN, both end as "not available". A missing name changes nothing.
- One point was found and repaired before this pass: a short summary on the same line as the language was lost. It has its own case now.
- The red run and the repaired head differ only in the source file.
- The meaning was read by echo-theo-videos-t3-code, not the author, on an earlier head with the same words for the model: ten of ten conversations in the right language, no wrong day, and the next step named where one is still ahead.

Tier 1. Runtime file: src/monitoring/contextLayers/inboxCatchUp.ts. Test file: tests/integration/context-layer-chunks.test.ts.

- **Harm removed.** The summary came back in a language the messages were not written in. Seen on 28 December 2026 in seven of ten summaries of English conversations. The words asked for a summary “in their language”, and a small model often misread that. A second fault was found while the first was repaired: the model did not know when a message was sent, so “tomorrow” in a message of yesterday was told as if it meant the day after today.
- **Smallest change.** Other words for the model, the day of each message beside its text, and one pattern that takes the name of the language off the answer. No new call, address, setting or service.
- **Left out on purpose.** Which messages are summarized, which subscription answers, the time limit, the daily limit and what the page says when there is no summary.
- **Over-block and under-block.** Over-block and under-block: what is taken off the answer.
- **Failure.** If the model names only a language and writes nothing after it, the page says that no summary is available, as it does for every missing answer. A new tap asks again.
- **Does the server wait?** Nobody waits longer. It is still one call, with the same time limit. In ten tries on 28 December 2026 an answer took 7 to 8 seconds.
- **Layer and authority.** None is added. The change allows nothing and blocks nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that shows the conversation writes the summary. Nothing new is sent between machines. The days are those of the computer the agent runs on, not of the phone of the reader; close to midnight the two can differ by one day.
- **External surfaces.** The text behind the button Catch me up. The address, the fields of the answer and the messages that are read stay the same.
- **Rollback.** Reverting the commit brings back the old words. Nothing is stored on disk, so nothing is left over.
- LIVE: on with the installation

### Seen before

- **What one sees:** the summary is in the language of the messages. If they mix languages, it is in the one most of them use.
- **Days are written as dates.** “Tomorrow” in an older message becomes the date it meant.
- **A next step that is still ahead** comes in the last sentence. The session that found the fault asked for that, because it is what one looks for after an absence.
- **The summary has at most 80 words.** The page takes 800 characters; a longer one would be refused.
- **If the messages say too little,** the page says that no summary is available, as before.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **Why 80 words, when the page takes 800 characters.** The limit is there for the reader and for the page. The button promises two or three sentences. An answer over 800 characters is refused whole, and a model cannot count its characters. With 80 words the longest answer in 80 tries had 615 characters. A model that gets the 800 characters as its limit would sometimes go over it, and then the person reads nothing.
- **The pattern could take off something that belongs to the summary.** Only a text that begins with “Language:” is touched, and the model has just been asked to begin exactly like that. If it leaves the name out, nothing is taken off. A real summary that begins with this word is thinkable; it would lose one word, not the summary.
- **The day of the computer.** The conversation list shows times, and the summary says dates, so two computers in two time zones can differ by one day around midnight. The words of the messages themselves are not changed. The paper names this limit. The address does not carry the time zone of the reader today, and a new field for that is more than this repair needs.
- **The look after the installation** has an owner and a place: another session, the one that found the fault, asks the installed version twice for the same ten conversations, and the look stands on the list of owed looks. The words themselves were tried before, not only planned.
- **Why the simple instruction is not enough.** It was tried first. “Write in the same language as the messages” still gave another language in 3 of 40 tries on real conversations, “do not translate” in 6 of 40. With no word about the language at all, most Spanish, German and French messages came back in English. Only when the model names the language first was the language right in every try that gave a summary. That line has to be taken off again, and that is the pattern.

### Framework generality

A person who comes back to a conversation can tap Catch me up. The agent then writes two or three sentences about the messages they have not read. Whichever signed-in subscription answers gets the same words.
