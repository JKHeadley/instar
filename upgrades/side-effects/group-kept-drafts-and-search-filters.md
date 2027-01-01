# Side-Effects Review — Group: An unsent message stays, and a conversation search can be narrowed

**Version / slug:** `group-kept-drafts-and-search-filters`

**Change class:** capability — ladder: not applicable: a person chooses filters for one read, which decides nothing by itself and needs no rollout switch, and the other member is a correction

1. **Harm, one per member:** (1) Whoever opened the board to check a detail lost the unsent message and had to type it again. (2) An older message could not be found although it was there, and an empty answer looked final when a computer had not answered.
2. **Smallest change:** (1) The unsent text stays with the current session in the open page and is shown again when that session returns. (2) Filters for who sent a message, what was attached and which days to include. They are applied before the results are limited, and the page says when some messages could not be checked.
3. **Left out:** (1) The text lasts only in the open page. Reloading, closing the page or signing out clears it. Attachments are not saved with the text. The page can detect a replacement only when the session list reports it. (2) Search still requires text. The sender filter distinguishes people from the agent. Searching by individual name and jumping directly to a day remain open. The media filter does not cover Slack attachments or sent Telegram media.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| An unsent message in Sessions survives a look at the board | group-kept-drafts-and-search-filters.md | upgrades/side-effects/kept-drafts-and-search-filters.eli16.md |
| A conversation search can be narrowed | group-kept-drafts-and-search-filters.md | upgrades/side-effects/kept-drafts-and-search-filters.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both keep something from getting lost in the dashboard: a message that is not sent yet, and an older message that a search did not show, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the unsent message no setting is added. For the search filters no setting is added.

## Side-effects questions

1. **Over-block:** A full reload loses the text even when the same person signs in again. This is a convenience within the open page only. A photo without recorded attachment information is missed by the media filter. The page names the supported sources.
2. **Under-block:** That a session was replaced is seen only when the session list reports a new identity. The server may have accepted a request before the browser canceled it. An older Slack entry in the index can remain until a complete read confirms that the message is gone. An entry alone cannot make a message visible.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No authority changes. No authority changes. A conversation that somebody may not read gives neither a hit nor a count. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The same words for sending and for a refusal are used. Signing out clears the boxes and the connection. Opening a result still takes the reader to that message. Words and meaning use the same filters.
6. **External surfaces:** The message box, the handling of an upload and the clean-up when signing out. No route, notice or message; The web search form, the search route, the signed reads on other computers and the instructions for the agent. No notice or message.
7. **Multi-machine posture:** The text belongs to the browser page, the computer, the terminal and the session. Nothing is synchronized to another device. Signed requests carry the chosen filters to the other computers. Each of them checks access and its own records, and a missing computer limits what the count can claim.
8. **Rollback cost:** revert the commit, or one member's files. Before a revert unsent text has to be sent or copied, then the dashboard is reloaded. There are no saved texts to convert. After a revert the dashboard is reloaded. No stored choices or index format have to be converted.

## Framework generality

The same page handles the message box for every engine. Both ways of searching use the same conversations and the same filters for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the eight planned cases of 26 fail. With it all 20156 cases of the 154 named files pass.
- Without the change exactly the eleven planned cases of 97 fail. With it all 22309 cases of the 276 named files pass.

## 6b. Operator-surface quality

The box grows with its lines up to six and then scrolls. Filters starts folded beneath the search field.

## 6c. Delight the user

Your half-written message waits for you, and an older message can be found by day, sender or attachment.

The pictures come from a real browser with invented content.

A message typed in Sessions, and the same session after a look at the board, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/session-drafts/before-typed-390.png
- After: upgrades/side-effects/shots/session-drafts/after-typed-390.png

- Before: upgrades/side-effects/shots/session-drafts/before-typed-1280.png
- After: upgrades/side-effects/shots/session-drafts/after-typed-1280.png

- Before: upgrades/side-effects/shots/session-drafts/before-returned-390.png
- After: upgrades/side-effects/shots/session-drafts/after-returned-390.png

- Before: upgrades/side-effects/shots/session-drafts/before-returned-1280.png
- After: upgrades/side-effects/shots/session-drafts/after-returned-1280.png

The search in Conversations before and after words are entered, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/narrow-a-conversation-search/before-idle-390.png
- After: upgrades/side-effects/shots/narrow-a-conversation-search/after-idle-390.png

- Before: upgrades/side-effects/shots/narrow-a-conversation-search/before-idle-1280.png
- After: upgrades/side-effects/shots/narrow-a-conversation-search/after-idle-1280.png

- Before: upgrades/side-effects/shots/narrow-a-conversation-search/before-results-390.png
- After: upgrades/side-effects/shots/narrow-a-conversation-search/after-results-390.png

- Before: upgrades/side-effects/shots/narrow-a-conversation-search/before-results-1280.png
- After: upgrades/side-effects/shots/narrow-a-conversation-search/after-results-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. Returning to the page sends and starts nothing. Each search is started by the reader. Nothing is repeated by itself.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - An unsent message in Sessions survives a look at the board: Earlier landed changes: none near. Words searched: unsent, board, survives, box, scrolls, erased, upload, edit.
  - A conversation search can be narrowed: Earlier landed changes: none near. Words searched: media, narrowed, search, filters, searching, attachment, explanation, choices.
- **Differs:** The page already followed what was sent in each session, but it dropped what was not sent yet. The search limited its results first, and it had no way to say which messages it could not check.

## Constitution check

Checked for each change by 1 January 2027 (one check for the unsent message; one check for the search filters), every run completed; every point is answered in the member's record: One completed check for the unsent message, its points are answered in the record, One completed check for the search filters, its points are answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/session-drafts/before-typed-390.png, upgrades/side-effects/shots/session-drafts/after-typed-390.png, upgrades/side-effects/shots/session-drafts/before-typed-1280.png, upgrades/side-effects/shots/session-drafts/after-typed-1280.png, upgrades/side-effects/shots/session-drafts/before-returned-390.png, upgrades/side-effects/shots/session-drafts/after-returned-390.png, upgrades/side-effects/shots/session-drafts/before-returned-1280.png, upgrades/side-effects/shots/session-drafts/after-returned-1280.png, upgrades/side-effects/shots/narrow-a-conversation-search/before-idle-390.png, upgrades/side-effects/shots/narrow-a-conversation-search/after-idle-390.png, upgrades/side-effects/shots/narrow-a-conversation-search/before-idle-1280.png, upgrades/side-effects/shots/narrow-a-conversation-search/after-idle-1280.png, upgrades/side-effects/shots/narrow-a-conversation-search/before-results-390.png, upgrades/side-effects/shots/narrow-a-conversation-search/after-results-390.png, upgrades/side-effects/shots/narrow-a-conversation-search/before-results-1280.png, upgrades/side-effects/shots/narrow-a-conversation-search/after-results-1280.png. Before, the box for the message is empty again after a look at the board. After, the whole text stands there, and the box has grown to six lines. At 390 points the longer text scrolls inside the box. The attachment button, Keys and Send stay visible at both widths. The data is made up, and the live terminal is not part of the pictures. Before, there is no way to narrow a search. After, one folded line Filters stands beneath the field. Opened, it offers media type, sender and two days, and the count says At least 1 message found. At 390 points the whole result is visible, and at 1280 points the first result begins at the lower edge. The data is made up.

## Member: An unsent message in Sessions survives a look at the board

- **Harm:** Opening the board to check a detail erased the message someone was typing in Sessions.
- **Smallest change:** Keep the unsent text with the current session in the open page and show it again when that session returns.
- **Left out on purpose:** The text lasts only in the open page. Reloading, closing the page or signing out clears it. Attachments are not saved with the text. The page can detect a replacement only when the session list reports it.

### Summary of the change

The existing input tracker owns the edit. The page reuses it only for the same session identity. An edit revision distinguishes an untouched empty box from one typed into and erased while a file was being uploaded.

### Decision-point inventory

A board visit preserves the draft. A different session on the same terminal starts empty. Once the browser sees a replacement or a newer edit, it cancels the pending upload. It cannot recall an accepted request.

### 1. Over-block

A full reload loses the draft even when the same person signs in again. This is an in-page convenience only.

### 2. Under-block

Replacement detection depends on the session list reporting a new identity. The server may have accepted a request before the browser canceled it.

### 3. Level-of-abstraction fit

Simplest sound route: The browser already tracks submissions for each session. The same tracker can keep the unsent edit without a second store.

### Framework generality

The same Sessions page handles the message box for each framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The same send and refusal messages are used. Sign-out clears the inputs and connection. The change does not add a server route or a retry.

### 6. External surfaces

The web session list, the message field, upload handling and sign-out cleanup.

### 6b. Operator-surface quality

Return from the board to the same session to find the exact words you typed. The box grows with wrapped lines up to six and then scrolls.

### 6c. Delight the user

The dark theme comparison uses two invented sessions and a simulated connection. Before the change the returned box is blank. Afterwards it keeps the exact text. The attachment control, Keys and Send stay visible at both widths. At 390 pixels the longer text scrolls inside the six-line box and returns to its first line. The separate unlock check found both boxes empty. The plain terminal fallback belongs to the simulated connection. No physical phone or live terminal was tested.

Typed at 390 pixels

- Before: upgrades/side-effects/shots/session-drafts/before-typed-390.png

![Before: typed at 390](shots/session-drafts/before-typed-390.png)

- After: upgrades/side-effects/shots/session-drafts/after-typed-390.png

![After: typed at 390](shots/session-drafts/after-typed-390.png)

Returned at 390 pixels

- Before: upgrades/side-effects/shots/session-drafts/before-returned-390.png

![Before: returned at 390](shots/session-drafts/before-returned-390.png)

- After: upgrades/side-effects/shots/session-drafts/after-returned-390.png

![After: returned at 390](shots/session-drafts/after-returned-390.png)

Typed at 1280 pixels

- Before: upgrades/side-effects/shots/session-drafts/before-typed-1280.png

![Before: typed at 1280](shots/session-drafts/before-typed-1280.png)

- After: upgrades/side-effects/shots/session-drafts/after-typed-1280.png

![After: typed at 1280](shots/session-drafts/after-typed-1280.png)

Returned at 1280 pixels

- Before: upgrades/side-effects/shots/session-drafts/before-returned-1280.png

![Before: returned at 1280](shots/session-drafts/before-returned-1280.png)

- After: upgrades/side-effects/shots/session-drafts/after-returned-1280.png

![After: returned at 1280](shots/session-drafts/after-returned-1280.png)

### 7. Multi-machine posture

A draft belongs to the browser page, computer, terminal and session. A local session arriving on the live connection before the computer list uses the local computer identity when available. Nothing is synchronized to another device.

### 8. Rollback cost

Revert the change and reload the dashboard after sending or copying any unsent text. There are no saved drafts to migrate.

### Conclusion

A visit to the board preserves the draft within its session without sharing it with the next session. Type different drafts into two sessions, leave for the board and compare the exact text on return. Sign out and unlock again. Both fields should be empty and no message should have been sent.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. An edit remains local until a person chooses to send it. Returning to the page starts no message.

### Evidence pointers

tests/unit/console-session-attachment-race.test.ts, tests/unit/console-session-status-line.test.ts. Type different drafts into two sessions, leave for the board and compare the exact text on return. Sign out and unlock again. Both fields should be empty and no message should have been sent.

### Seen before

Return from the board to the same session to find the exact words you typed. The box grows with wrapped lines up to six and then scrolls.

### Constitution check

One completed run on January 1, 2027 checked 113 standards and raised three questions.

1. Multiple computers. The session can run on another computer. Its unsent words stay in the originating page because the person has not submitted them. Cross-device recovery would require a new store and transfer of that private text. That remains outside this navigation fix.
2. Replacement detection. The page stops a pending upload once it learns the terminal has a different session or sees a new edit. The browser cannot guarantee delivery to the original session before it learns of a change, or recall an accepted request. The release record now states that limit.
3. Live verification. The independent review covers code and simulated browser evidence. After installation, repeat the board visit and sign-out on a real test session using invented text. The installed behavior remains unverified.

### Second-pass review

**Reviewer:** Codex Builder Two, independent of the author.

**Verdict:** PASS on the code at 16d184df3ce3d31a429f5190c3329f1574c24857. On January 1 the reviewer confirmed that the full fix and test patches on the new base match byte for byte and renewed the code and picture approval for d5c5d4450e40128388bfebcd0bfe4b142bac0caa. Only the card view changed in the dashboard between bases. The reviewer confirmed a matching computer list refresh keeps a new local session’s draft and a replacement clears it.

On January 1, 2027 at 02:52 Pacific the reviewer opened all eight pictures and four additional wrapped and unlocked views. The earlier return boxes were empty. The revised ones held the text, with the controls visible even at 390 pixels. The run record shows separate drafts, exact whitespace, empty fields after unlocking, no send and no text in local or session storage.

The pictures were before-typed-390.png, after-typed-390.png, before-returned-390.png, after-returned-390.png, before-typed-1280.png, after-typed-1280.png, before-returned-1280.png and after-returned-1280.png.

Tier 1. Runtime file: dashboard/console/console.js, dashboard/console/sessions-model.js, dashboard/console/sessions.js. Test file: tests/unit/console-session-attachment-race.test.ts, tests/unit/console-session-status-line.test.ts.

- **Harm removed.** Opening the board to check a detail erased the message someone was typing in Sessions.
- **Smallest change.** Keep the unsent text with the current session in the open page and show it again when that session returns.
- **Left out on purpose.** The text lasts only in the open page. Reloading, closing the page or signing out clears it. Attachments are not saved with the text. The page can detect a replacement only when the session list reports it.
- **Over-block and under-block.** A missing or changed identity may discard an edit. Keeping it for an unrelated session would reveal the previous text.
- **Failure.** A definite refusal returns the submitted text to the matching session. A late response for a replaced session cannot refill its replacement. Canceling a browser request cannot undo work the server already accepted.
- **Does the server wait?** The page holds the text locally. Returning to a known session needs no separate draft request.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A draft belongs to the browser page, computer, terminal and session. A local session arriving on the live connection before the computer list uses the local computer identity when available. Nothing is synchronized to another device.
- **External surfaces.** The web session list, the message field, upload handling and sign-out cleanup.
- **Rollback.** Revert the change and reload the dashboard after sending or copying any unsent text. There are no saved drafts to migrate.
- LIVE: To be looked at after the installation: use an invented draft, visit the board and return, then verify that signing out clears the field.

### Seen before

Return from the board to the same session to find the exact words you typed. The box grows with wrapped lines up to six and then scrolls.

### Constitution check

One completed run on January 1, 2027 checked 113 standards and raised three questions.

1. Multiple computers. The session can run on another computer. Its unsent words stay in the originating page because the person has not submitted them. Cross-device recovery would require a new store and transfer of that private text. That remains outside this navigation fix.
2. Replacement detection. The page stops a pending upload once it learns the terminal has a different session or sees a new edit. The browser cannot guarantee delivery to the original session before it learns of a change, or recall an accepted request. The release record now states that limit.
3. Live verification. The independent review covers code and simulated browser evidence. After installation, repeat the board visit and sign-out on a real test session using invented text. The installed behavior remains unverified.

### Framework generality

The same Sessions page handles the message box for each framework.

## Member: A conversation search can be narrowed

- **Harm:** Recent messages could crowd an older match out of the search results. A partial search could also look like a complete count.
- **Smallest change:** Apply the chosen filters before limiting the results and show when some messages could not be checked.
- **Left out on purpose:** Search still requires text. Sender distinguishes people from the agent. Searching by individual name and jumping directly to a day remain open. The media filter does not cover Slack attachments or sent Telegram media.

### Summary of the change

The browser computes the local day boundaries and sends them with the filters. The server selects visible messages before counting. The meaning search checks for an additional Slack row to detect a limited history.

### Decision-point inventory

A hidden conversation contributes neither hits nor counts. The end day includes its last instant. Media is selected from recorded attachment facts. A partial response cannot establish a complete empty result.

### 1. Over-block

A photo without recorded attachment information is missed. The media explanation names the supported sources.

### 2. Under-block

An older Slack index entry can remain until a complete read confirms its absence. An index entry alone cannot make a message visible.

### 3. Level-of-abstraction fit

Simplest sound route: The browser knows the calendar. Each computer checks access and filters against its own records. The combined response describes its coverage.

### Framework generality

Both modes use the same visible conversations and the same filter values across agent frameworks.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Opening a result still takes the reader to that message. Searching inside one chat shares the same search module and needs a separate comparison when joined.

### 6. External surfaces

The web search form, the search route, remote reads, local message indexes and the instructions for the agent.

### 6b. Operator-surface quality

In Conversations, open Filters under the search field. Choose a media type, sender or range of days. Clear filters removes those choices.

### 6c. Delight the user

The light theme comparison uses invented messages. Filters starts folded. Opening it keeps the text field visible and shows the media explanation next to the choices. The result count says “At least 1 message found.” and names the gap in coverage. At 390 pixels the Garden snippet fits. At 1280 pixels the first result begins at the lower edge and its snippet requires scrolling. These images use the identical web files from the preceding revision. They do not exercise the live Slack index.

Idle at 390 pixels

- Before: upgrades/side-effects/shots/narrow-a-conversation-search/before-idle-390.png

![Before: idle at 390](shots/narrow-a-conversation-search/before-idle-390.png)

- After: upgrades/side-effects/shots/narrow-a-conversation-search/after-idle-390.png

![After: idle at 390](shots/narrow-a-conversation-search/after-idle-390.png)

Results at 390 pixels

- Before: upgrades/side-effects/shots/narrow-a-conversation-search/before-results-390.png

![Before: results at 390](shots/narrow-a-conversation-search/before-results-390.png)

- After: upgrades/side-effects/shots/narrow-a-conversation-search/after-results-390.png

![After: results at 390](shots/narrow-a-conversation-search/after-results-390.png)

Idle at 1280 pixels

- Before: upgrades/side-effects/shots/narrow-a-conversation-search/before-idle-1280.png

![Before: idle at 1280](shots/narrow-a-conversation-search/before-idle-1280.png)

- After: upgrades/side-effects/shots/narrow-a-conversation-search/after-idle-1280.png

![After: idle at 1280](shots/narrow-a-conversation-search/after-idle-1280.png)

Results at 1280 pixels

- Before: upgrades/side-effects/shots/narrow-a-conversation-search/before-results-1280.png

![Before: results at 1280](shots/narrow-a-conversation-search/before-results-1280.png)

- After: upgrades/side-effects/shots/narrow-a-conversation-search/after-results-1280.png

![After: results at 1280](shots/narrow-a-conversation-search/after-results-1280.png)

### 7. Multi-machine posture

Signed requests carry the chosen filters to other computers. Results are combined after checking access and removing duplicates. A missing computer or incomplete history limits what the count can claim.

### 8. Rollback cost

Revert the change and reload the dashboard. No stored filter choices or new index format require conversion.

### Conclusion

Readers can narrow the results they are allowed to see and distinguish a limited search from a complete one. Search an older day that includes a late photo, then move the day boundary. Compare counts with the visible messages and repeat after a computer fails to answer.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each search is initiated by the reader. No scheduled retry or automatic message is created.

### Evidence pointers

tests/e2e/conversation-search-alive.test.ts, tests/integration/conversation-search.test.ts, tests/unit/console-chat-list-states.test.ts, tests/unit/conversation-search.test.ts. Search an older day that includes a late photo, then move the day boundary. Compare counts with the visible messages and repeat after a computer fails to answer.

### Seen before

In Conversations, open Filters under the search field. Choose a media type, sender or range of days. Clear filters removes those choices.

### Constitution check

One completed run on January 1, 2027 checked 113 standards and raised three questions.

1. Maturation Path. The filters are available to the reader on installation. They start folded with no selections. Check that an unchanged search still works, then compare one filtered word search with the same choices in meaning search. No wider history access, automated action or default filter is introduced. Revert if matches outside the chosen range appear or a partial search claims completeness.
2. Search text. Both existing search modes start with a query. A word index needs terms and the meaning index needs a query to compare. Browsing every attachment by date alone would need a different way to enumerate visible messages and handle paging. This release leaves that use open and explains the text requirement before sending a request.
3. simplestRobustRoute. Start with a nonempty search in the reader’s existing conversation scope. Validate choices and dates before requesting results. Keep the same search routes, filter visible records before counting and return either the matches or an explicit coverage limit. The end check compares both modes and preserves an older index entry when the Slack window is incomplete.

### Second-pass review

**Reviewer:** Codex Builder One, independent of the author.

**Verdict:** PASS on the code at ddba91d6a258b4940ef9e99fc568f55675e0e01b. The reviewer opened all eight pictures on January 1, 2027 at 02:49 Pacific.

The reviewer found that a limited Slack history could look complete and cause older indexed messages to be dropped. The revised reader detects the limit and keeps those entries. The dashboard tree is identical to the pictured revision. Both sizes show the filter controls and incomplete count. At desktop width the snippet falls below the visible area.

Pictures inspected on both widths include before-idle-390.png, after-idle-390.png, before-results-390.png, after-results-390.png, before-idle-1280.png, after-idle-1280.png, before-results-1280.png, after-results-1280.png.

Tier 1. Runtime file: dashboard/console/chat-search.js, dashboard/console/console.css, src/core/poolRouteGet.ts, src/data/awareness/web-chat-search.md, src/memory/ConversationEmbeddingIndex.ts, src/memory/TopicMemory.ts, src/server/conversationMeaningSearch.ts, src/server/mobileConversationSearchRoutes.ts. Test file: tests/e2e/conversation-search-alive.test.ts, tests/integration/conversation-search.test.ts, tests/unit/console-chat-list-states.test.ts, tests/unit/conversation-search.test.ts.

- **Harm removed.** Recent messages could crowd an older match out of the search results. A partial search could also look like a complete count.
- **Smallest change.** Apply the chosen filters before limiting the results and show when some messages could not be checked.
- **Left out on purpose.** Search still requires text. Sender distinguishes people from the agent. Searching by individual name and jumping directly to a day remain open. The media filter does not cover Slack attachments or sent Telegram media.
- **Over-block and under-block.** A limited history can leave out a real match. The page identifies the search as incomplete even if no matching row came back.
- **Failure.** Invalid filters are rejected. Missing replies and search limits remain visible. A truncated Slack history cannot establish that an older indexed message was deleted.
- **Does the server wait?** This is a request from the search field. The page does not wait for an absent computer to return before showing available matches.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Signed requests carry the chosen filters to other computers. Results are combined after checking access and removing duplicates. A missing computer or incomplete history limits what the count can claim.
- **External surfaces.** The web search form, the search route, remote reads, local message indexes and the instructions for the agent.
- **Rollback.** Revert the change and reload the dashboard. No stored filter choices or new index format require conversion.
- LIVE: To be looked at after the installation: search for an invented message on the last evening of a selected day, change modes, then clear the choices.

### Seen before

In Conversations, open Filters under the search field. Choose a media type, sender or range of days. Clear filters removes those choices.

### Constitution check

One completed run on January 1, 2027 checked 113 standards and raised three questions.

1. Maturation Path. The filters are available to the reader on installation. They start folded with no selections. Check that an unchanged search still works, then compare one filtered word search with the same choices in meaning search. No wider history access, automated action or default filter is introduced. Revert if matches outside the chosen range appear or a partial search claims completeness.
2. Search text. Both existing search modes start with a query. A word index needs terms and the meaning index needs a query to compare. Browsing every attachment by date alone would need a different way to enumerate visible messages and handle paging. This release leaves that use open and explains the text requirement before sending a request.
3. simplestRobustRoute. Start with a nonempty search in the reader’s existing conversation scope. Validate choices and dates before requesting results. Keep the same search routes, filter visible records before counting and return either the matches or an explicit coverage limit. The end check compares both modes and preserves an older index entry when the Slack window is incomplete.

### Framework generality

Both modes use the same visible conversations and the same filter values across agent frameworks.
