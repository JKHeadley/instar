# Side-Effects Review — Group: chats open at first unread message, reports leave no copy, unread commands leave traces

**Version / slug:** `group-chats-open-where-you-left-off-and-reports-leave-nothing-behind`

**Change class:** capability — ladder: not applicable: the page uses the history and read positions that exist without a switch, and the other two are repairs

1. **Harm, one per member:** (1) Opening a busy conversation at the newest message could leave the beginning of the unread discussion several screens above the reader. (2) The owner of a feedback report can take it back, and then no word of it may remain. But the program that answers our question can save the question as a file of its own, which nobody would find when the report is taken back. (3) A hook answers for a command that nobody can check at that moment. Whether the answer was right can be judged only later, and the log names only the session and the time. When a session runs several commands within seconds, finding the right one is a guess.
2. **Smallest change:** (1) When a web chat is opened, the page goes to the first unread message it can identify, and the button New messages shows how many are waiting. LIVE: on with the installation. (2) One mark on the call, leave no record. Claude Code and Codex are then started with the switch they already have for it, and every other way of asking a model refuses such a call. LIVE: on with the installation. (3) The hook also writes a fingerprint: the time, the session, the answer with its fixed reason, the SHA-256 of the command and its length. The command itself is not written again. LIVE: on with the update of the hooks.
3. **Left out:** (1) A search result, a direct link or a saved reading position still takes priority. (2) The reviewers of the step that repairs reported problems; they get the mark together with the reports. All other calls keep their files as before. (3) A page, a notice or a setting. Who may read the transcript of a session is unchanged.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Open a web chat at the first unread message | group-chats-open-where-you-left-off-and-reports-leave-nothing-behind.md | upgrades/side-effects/chats-open-where-you-left-off-and-reports-leave-nothing-behind.eli16.md |
| A report that an AI reads leaves no copy in the files of that AI program | group-chats-open-where-you-left-off-and-reports-leave-nothing-behind.md | upgrades/side-effects/chats-open-where-you-left-off-and-reports-leave-nothing-behind.eli16.md |
| A command that nobody could read can be found again later, with the answer it got | group-chats-open-where-you-left-off-and-reports-leave-nothing-behind.md | upgrades/side-effects/chats-open-where-you-left-off-and-reports-leave-nothing-behind.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all are small, share no file and stand on the same release, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the chat page a revert does. For the reports a revert does. For the hook a revert does.

## Side-effects questions

1. **Over-block:** When a request for older messages is incomplete, the read position can lag behind what the reader has seen. An agent whose only model is Gemini or pi no longer gets a review of reports, until those programs can promise the same. Nothing more is refused than before.
2. **Under-block:** A visit asks for at most five earlier pages by itself; a first unread message farther back needs scrolling. What the company behind a model keeps is not covered, and the name of a group of reports is still made from the heading of its first one. A question without a command, or with a session id of an unknown form, leaves no line. When the transcript of a session is gone, its fingerprint leads nowhere.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The same people have access to the same conversations. No authority changes; the permission of the owner stays the only thing that lets a report be read. The record permits nothing and changes no answer. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The page holds its read reports while it opens and across an incomplete history. Calls without the mark start exactly as before. An agent without an account pool reads its usage of Codex from saved sessions, where the few marked calls are missing. The line in the log of the watcher stays as it was, and other questions stay undecided and leave nothing.
6. **External surfaces:** The Conversations page: a divider above the first unread message and a count on the button that was there; None for the reports: no screen and no message to a person; For the hook a file on the machine, readable by its owner only; backups, Git and the file pages leave its folder out.
7. **Multi-machine posture:** The page uses the read position and the history of the conversation, also when another computer answers late. The review runs only on the machine that collects reports, and a saved file would stay on that machine alone. Each machine writes about its own sessions, because the transcript is there too.
8. **Rollback cost:** revert the commit, or one member's files. After a revert a chat opens at its newest message again; no stored format changes. After a revert the programs save such a question again; nothing is stored in a new form. After a revert the hook is written anew at the next update; the file stays and may be deleted.

## Framework generality

The page reads stored messages, whichever agent program answers. Claude Code and Codex honour the mark. Gemini, pi, the interactive pool, the last resort and both Gemini keys have no proven way and refuse. Only Claude Code asks this hook. The other programs have no such question and get no such record.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The chats: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 131 of 142 cases of the two test files pass and exactly eleven fail. With the repair, joined with main, on the Mac mini on 29 December 2026: all 927 cases of the 25 named files pass (875 unit, 41 integration, 11 end to end), none skipped.
- The reports: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 51 of 75 cases of the five test files pass and exactly 24 fail. With the repair, joined with main, on the Mac mini on 29 December 2026: all 21407 cases of the 240 named files pass (20978 unit, 302 integration, 127 end to end), 10 more are switched off in main itself, before this change.
- The hook: without the repair but with the new test, joined with main, on a Linux machine on 29 December 2026: 6 of 7 cases of the test file pass and exactly one fails. With the repair, joined with main, on the Mac mini on 29 December 2026: all 17187 cases of the 66 named files pass (16958 unit, 23 integration, 206 end to end), none skipped.

## 6b. Operator-surface quality

The page Conversations. None for the reports. None for the hook.

## 6c. Delight the user

A reader who comes back starts with the first message they missed.

The pictures come from a real browser with invented content.

A conversation with 24 unread messages, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/web-chat-first-unread/before-390.png
- After: upgrades/side-effects/shots/web-chat-first-unread/after-390.png
- After loading older messages: upgrades/side-effects/shots/web-chat-first-unread/earlier-390.png

- Before: upgrades/side-effects/shots/web-chat-first-unread/before-1280.png
- After: upgrades/side-effects/shots/web-chat-first-unread/after-1280.png
- After loading older messages: upgrades/side-effects/shots/web-chat-first-unread/earlier-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added; an opening asks for at most five earlier pages. A visit asks for at most five earlier pages by itself and stops sooner when the first unread message is found or the reader moves away. The reports add no loop or timer. A refused call counts like any failed review, and repeated failures pause the review as before. The hook adds one line for each answer and keeps two files at most.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The button to the first new message existed; the page did not go there by itself. Nothing told an engine that one call must leave nothing. The hook wrote a line for its answer without anything that led to the command.

## Constitution check

Checked for each change by 29 December 2026 (one check for the chat page; one check for the reports; one check for the hook), every run completed; every point is answered in the member's record: One completed check for the chat page against 113 standards with two questions, both answered in its record, One completed check for the reports against 113 standards with six points, each answered in its record, One completed check for the hook, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/web-chat-first-unread/before-390.png, upgrades/side-effects/shots/web-chat-first-unread/after-390.png, upgrades/side-effects/shots/web-chat-first-unread/earlier-390.png, upgrades/side-effects/shots/web-chat-first-unread/before-1280.png, upgrades/side-effects/shots/web-chat-first-unread/after-1280.png, upgrades/side-effects/shots/web-chat-first-unread/earlier-1280.png. Before, the chat opens at its last message, Stop 70, at both widths. Now it opens at the line "Unread messages" above Stop 47, and the button says "New messages (24)". After older messages are loaded, the same button and count stay. The conversation is invented. The pictures after the change were made before the search field above the list was added to the release; the change does not touch it.

## Member: Open a web chat at the first unread message

- **Harm:** Opening a busy conversation at the newest message could leave the beginning of the unread discussion several screens above you.
- **Smallest change:** When you open a web chat, the page takes you to the first unread message it can identify. The New messages button shows how many messages are waiting.
- **Left out on purpose:** A search result, a direct link or your saved reading position still takes priority.

### Summary of the change

When you open a web chat, the page takes you to the first unread message it can identify. The New messages button shows how many messages are waiting.

### Decision-point inventory

A search result, a direct link or your saved reading position still takes priority.

### 1. Over-block

When a history request is incomplete, the read position can lag behind what you have seen.

### 2. Under-block

A complete reply is needed before reporting a read across a gap.

### 3. Level-of-abstraction fit

Simplest sound route: The web page uses the existing read position and conversation history. It holds read reports during opening and across incomplete history. It measures a visible message before and after inserting earlier rows.

### Framework generality

People opening a conversation on the web see the unread divider and a count on the existing button.

### 4. Signal and authority

The same people have access to the same conversations. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The page compares message positions and visibility. It makes no judgment about message content.

### 5. Interactions

A search result, a direct link or your saved reading position still takes priority.

### 6. External surfaces

People opening a conversation on the web see the unread divider and a count on the existing button.

### 6b. Operator-surface quality

The divider marks the first unread message. The existing New messages button carries the count and takes the reader to the end. Opening a chat asks for no approval and changes no permissions.

### 6c. Delight the user

The first unread message appears at the top when there is room below it. A reader can continue down the conversation or press New messages to reach the latest reply. The count uses the existing button and leaves the message text untouched. Scrolling up keeps the same message in view on a phone and a computer.

The pictures use invented messages.

- Before: upgrades/side-effects/shots/web-chat-first-unread/before-390.png

![Phone. Prior opening](shots/web-chat-first-unread/before-390.png)

- After: upgrades/side-effects/shots/web-chat-first-unread/after-390.png

![Phone. Opening at the unread divider](shots/web-chat-first-unread/after-390.png)

![Phone. After loading older messages](shots/web-chat-first-unread/earlier-390.png)

- Before: upgrades/side-effects/shots/web-chat-first-unread/before-1280.png

![Computer. Prior opening](shots/web-chat-first-unread/before-1280.png)

- After: upgrades/side-effects/shots/web-chat-first-unread/after-1280.png

![Computer. Opening at the unread divider](shots/web-chat-first-unread/after-1280.png)

![Computer. After loading older messages](shots/web-chat-first-unread/earlier-1280.png)

### 7. Multi-machine posture

The web page uses the existing read position and conversation history. It holds read reports during opening and across incomplete history. It measures a visible message before and after inserting earlier rows.

### 8. Rollback cost

Restore the prior conversation view and reload the dashboard. No stored format changes.

### Conclusion

A visit can request up to five earlier pages automatically. Older unread messages can require scrolling. Choosing to go to the end clears the count even if older pages have yet to load, provided no reply from a computer is missing. In Chromium at 390 and 1280 pixels, the example opened at message 47 with 24 unread. Inserting 20 earlier messages moved the tracked row by half a pixel or less. The browser check intercepted read reports.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A search result, a direct link or your saved reading position still takes priority.

### Evidence pointers

tests/unit/console-chats-page.test.ts, tests/unit/console-chats-visible-read.test.ts. In Chromium at 390 and 1280 pixels, the example opened at message 47 with 24 unread. Inserting 20 earlier messages moved the tracked row by half a pixel or less. The browser check intercepted read reports.

### Seen before

Opening a busy conversation at the newest message could leave the beginning of the unread discussion several screens above you.

### Constitution check

On 29 December 2026 at 17:07 Pacific, one review checked 113 standards and raised two questions about opening a conversation with a long unread history.

- **How far back the page looks.** The limit of five earlier pages controls how many history requests an opening can start on its own. It applies across the visit, including a late reply from another computer. The page checks the read position and the available messages. It stops looking sooner if it finds the boundary or the reader moves away. We chose five to bound the time spent opening a chat. We have no measurements to justify that exact number. The limit affects the dashboard and leaves the agent free to act.
- **What a reader may still have to do.** In a long conversation the first unread message can be farther back than those five pages. In that case the page cannot take the reader straight to it. As you scroll to the top, earlier messages load automatically. You can also use the Earlier messages button. Opening alone leaves the chat unread when the first unread message is still out of reach. Going to the end yourself clears the count even if older pages remain unloaded, including when a link took you to a particular message. A missing reply from a computer still holds the read position.

### Second-pass review

**Reviewer:** Claude Builder Four reviewed the final code. Codex Builder Two reviewed the pictures.

**Verdict:** PASS on revision 6 and all six pictures.

On 29 December 2026 at 16:10 Pacific I opened after-390.png, earlier-390.png, after-1280.png and earlier-1280.png. At both widths the unread divider starts at Stop 47 and the button shows 24 new messages. In the pictures taken after loading earlier messages the button for older messages has disappeared and Stop 22 is visible. The browser measurements put the change in that row’s position at half a pixel or less. The pictures use invented messages. The browser intercepted read reports, so the pictures establish layout only.

The whole program passed its type check on 29 December at 17:18 Pacific with revision dbe637ab joined to 1970394b. Revision 3a06aeab applied the original layout patch to b1abcebd. The only change to the page between 3a06aeab and dbe637ab is in maybeMarkRead. It lets a deliberate jump to the end mark the chat read even with older pages left, while holding a read across an incomplete reply. Claude Builder Four passed the code on 29 December after checking this condition and the tests. The linked-message case failed on revision 5 and passed on revision 6. All 22 tests in the visible-read file passed locally. The test uses a simulated device. The native SQLite binding was unavailable in that checkout. The layout is unchanged. The pictures establish layout for the earlier revision. The combined release will receive its own type check before admission.

On 29 December 2026 at 17:07 Pacific I opened before-390.png and before-1280.png and checked both against the original checksums. On b1abcebd the same Meadow trail chat opened at the bottom, with Stop 70 visible and a button to jump to the first new message. In both revised views the divider appears above Stop 47 without a tap. The baseline and revised pictures use the same sample conversation. The revised pictures were made before the search change was added to the base.

The two edited test files passed on GitHub’s Linux runner in firstunread6LG. The planned eleven failures matched by name on the Mini and on the second machine that ran the visible-read file. All 142 cases passed in each of three repeats on the Mini.

Tier 1. Runtime file: The conversation view and two dashboard test files change. The server and its access rules stay the same.. Test file: tests/unit/console-chats-page.test.ts, tests/unit/console-chats-visible-read.test.ts.

- **Harm removed.** Opening a busy conversation at the newest message could leave the beginning of the unread discussion several screens above you.
- **Smallest change.** When you open a web chat, the page takes you to the first unread message it can identify. The New messages button shows how many messages are waiting.
- **Left out on purpose.** A search result, a direct link or your saved reading position still takes priority.
- **Over-block and under-block.** A visit can request up to five earlier pages automatically. Older unread messages can require scrolling. Choosing to go to the end clears the count even if older pages have yet to load, provided no reply from a computer is missing.
- **Failure.** If the page cannot establish where the unread messages begin, it leaves the earlier messages control available when there is more history.
- **Does the server wait?** Only the open conversation waits for its history. The server starts no new background task.
- **Layer and authority.** The same people have access to the same conversations. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The web page uses the existing read position and conversation history. It holds read reports during opening and across incomplete history. It measures a visible message before and after inserting earlier rows.
- **External surfaces.** People opening a conversation on the web see the unread divider and a count on the existing button.
- **Rollback.** Restore the prior conversation view and reload the dashboard. No stored format changes.
- LIVE: on with the installation

### Seen before

Opening a busy conversation at the newest message could leave the beginning of the unread discussion several screens above you.

### Constitution check

On 29 December 2026 at 17:07 Pacific, one review checked 113 standards and raised two questions about opening a conversation with a long unread history.

- **How far back the page looks.** The limit of five earlier pages controls how many history requests an opening can start on its own. It applies across the visit, including a late reply from another computer. The page checks the read position and the available messages. It stops looking sooner if it finds the boundary or the reader moves away. We chose five to bound the time spent opening a chat. We have no measurements to justify that exact number. The limit affects the dashboard and leaves the agent free to act.
- **What a reader may still have to do.** In a long conversation the first unread message can be farther back than those five pages. In that case the page cannot take the reader straight to it. As you scroll to the top, earlier messages load automatically. You can also use the Earlier messages button. Opening alone leaves the chat unread when the first unread message is still out of reach. Going to the end yourself clears the count even if older pages remain unloaded, including when a link took you to a particular message. A missing reply from a computer still holds the read position.

### Framework generality

People opening a conversation on the web see the unread divider and a count on the existing button.

## Member: A report that an AI reads leaves no copy in the files of that AI program

- **Harm:** the owner of a feedback report can take it back, and then no word of it may remain. But the program that answers our question can save the question as a file of its own, and we would not find it when the report is taken back.
- **Smallest change:** one mark on the call, "leave no record". Claude Code and Codex are then started with the switch they already have for it. Every other way of asking a model refuses such a call.
- **Left out on purpose:** the reviewers of the step that repairs reported problems. They get the mark together with the reports, in the change that first gives them any. All other calls stay as they were, with their files.

### Summary of the change

IntelligenceOptions gains leaveNoRecord. ClaudeCliIntelligenceProvider adds --no-session-persistence in its three forms of call; CodexCliIntelligenceProvider adds --ephemeral on every login. Six other providers call refuseLeaveNoRecord first and throw. FeedbackReadinessArbiter, FeedbackTriageArbiter and secondOpinionSaysIgnore set the mark. With Codex as the registered reviewer the readiness call is bound to Codex: with a chosen account by requiredRoute, without one by pinnedFramework on the shared login, so the router makes no second attempt elsewhere. A Codex reviewer with an unknown model is refused before anything is sent. The diagnosis of a failed review keeps the check, the count and the model, and no longer an excerpt, an error text or cluster ids.

### Decision-point inventory

No model gets a new decision. The permission of the owner stays the only thing that lets a report be read.

### 1. Over-block

A call with the mark is refused by an engine that might in fact save nothing, because nobody has proved it.

### 2. Under-block

The mark covers files the program keeps on our machine. What the company behind a model keeps is not covered; the sentence the owner agreed to names those companies. The name of a group in our own store is still made from the heading of its first report; that is a separate piece of work.

### 3. Level-of-abstraction fit

Simplest sound route: the class that starts the program: only there the switch can be set, and only there it is known whether one exists.

### Framework generality

Claude Code and Codex honour the mark. Gemini, pi, the interactive pool, the last resort and both Gemini keys have no proven way and refuse. An agent that has only those reads no agreed report until such a way exists.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Calls without the mark start exactly as before. An agent without an account pool reads its usage of Codex from saved sessions; the few marked calls are missing there.

### 6. External surfaces

The review of feedback reports. No screen and no message to a person.

### 7. Multi-machine posture

The review runs only on the machine that collects reports. A saved file would stay on that machine alone, and no withdrawal would reach it. For a team nothing changes: nobody may read more than before.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

A report that is taken back is not left behind in the files of the program that read it. Without the change exactly 24 cases of the new tests fail: the record of a failed review holds words of the answer, a failed call is handed to another engine, and no engine is asked to leave no record.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One question, one answer, nothing kept. A refusal is counted by the existing limit for failed reviews.

### Evidence pointers

a new file, tests/unit/leave-no-record.test.ts, with one case through the real class that starts Codex, cases in readiness-arbiter, triage-arbiter and both readiness-brake tests, one line in two neighbouring readiness tests that now name their engine, and one line in the list tests/whole-src-scan-tests.json. Without the change exactly 24 cases of the new tests fail: the record of a failed review holds words of the answer, a failed call is handed to another engine, and no engine is asked to leave no record.

### Seen before

- **Searched:** every class that answers a question to a model, every caller that hands over a report, and what each keeps.
- **Found:** Codex already saves nothing when a pool account is given. The triage is already bound to Codex by requiredRoute; the readiness review was not. The strict way needs a chosen account, and an agent whose account choice is off or only observing has none; such an agent keeps its review on the shared login. The note about a failed readiness review also kept up to 600 characters of the answer, 300 of an error, and the names of the groups, which are made from the headings of reports.
- **Differs:** nothing told an engine that this one call must leave nothing.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named six points.

- **An agent that has only Gemini or pi gets no review of agreed reports.** True, and it stands under over-block. We have looked at what Claude Code and Codex write; for the others nobody has. A report that cannot be taken back completely is the greater harm. An engine leaves the refusing list with one line, as soon as somebody shows that it writes nothing.
- **One provider is enough.** It still is: with Claude alone or with Codex alone the review works. The refusal is about a promise, not about a company.
- **Marked calls of Codex are not counted.** They are. The program reports its use in the answer itself, and our own record of each call takes it from there. Only the reading of the account's limit from saved sessions misses them, on agents without a pool of accounts.
- **A second try with Claude would be possible.** Not here. The review is approved for one model, and the answer of any other was already thrown away before this change. So the report was handed over for nothing.
- **Work is left over.** It has an owner and a date now: the names of groups in our store and the note supplied by an error are looked at by 31 December, before the triage is switched on. The builder keeps it as a commitment.
- **The evidence shows the switch, not the empty folder.** Right as it was written. The folders were looked at: Claude Code saved the invented question without the switch and nothing with it, also when the call failed. Codex saved nothing with the switch, in a call that worked and in one that failed; its databases were searched for the invented word too. The paper says so now.

**Simplest route.** One mark on the call, set where a report is handed over, and the switch each program already has.

### Second-pass review

**Reviewer:** echo-identity-and-security-levels, not the author
**Verdict:** PASS on the code

- The first reading found two open paths: the note about a failed review still held the names of groups and the text of an error, and a Codex reviewer with an unknown model could reach another engine. Both are repaired and have a case each.
- The second reading confirmed the three places that write such a note, the cases that read it back from the store, and that an unknown model is refused before anything is sent.
- A first seal was taken back by the author: the strict way to Codex works only with a chosen account, and without one the review would have failed each time. Now such an agent keeps its review on the shared login, still on Codex only and still without a record. The reviewer read that difference and passed it.
- The reviewer read the tests and did not run them. The runs stand below as evidence of their own.
- Left for separate work: the names of groups in the store are made from headings, and a note supplied by an error is taken as it is; no engine supplies one today.

Tier 1. Runtime file: src/core/leaveNoRecord.ts (new, six lines), the eight classes that answer a question, src/core/types.ts, the two arbiters of the feedback factory FeedbackDrainService.ts, and one entry for the new file in src/data/stageBCertifiedSet.ts. Test file: a new file, tests/unit/leave-no-record.test.ts, with one case through the real class that starts Codex, cases in readiness-arbiter, triage-arbiter and both readiness-brake tests, one line in two neighbouring readiness tests that now name their engine, and one line in the list tests/whole-src-scan-tests.json.

- **Harm removed.** The owner of a feedback report can take it back, and then no word of it may remain. But the program that answers our question can save the question as a file of its own, and we would not find it when the report is taken back.
- **Smallest change.** One mark on the call, "leave no record". Claude Code and Codex are then started with the switch they already have for it. Every other way of asking a model refuses such a call.
- **Left out on purpose.** The reviewers of the step that repairs reported problems. They get the mark together with the reports, in the change that first gives them any. All other calls stay as they were, with their files.
- **Over-block and under-block.** An agent whose only model is Gemini or pi no longer gets a readiness review or a second opinion on reports. That is intended until those programs can promise the same.
- **Failure.** A refused or failed call counts like any failed review: nothing is decided, the reports wait and are tried again, and repeated failures pause the review as before.
- **Does the server wait?** No. One more word at the start of a program.
- **Layer and authority.** No authority changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The review runs only on the machine that collects reports. A saved file would stay on that machine alone, and no withdrawal would reach it. For a team nothing changes: nobody may read more than before.
- **External surfaces.** The review of feedback reports. No screen and no message to a person.
- **Rollback.** Revert the commit. Nothing is stored in a new form.
- LIVE: with the installation; no setting is needed. The receiving of reports is switched on by a step of its own.

### Seen before

- **Searched:** every class that answers a question to a model, every caller that hands over a report, and what each keeps.
- **Found:** Codex already saves nothing when a pool account is given. The triage is already bound to Codex by requiredRoute; the readiness review was not. The strict way needs a chosen account, and an agent whose account choice is off or only observing has none; such an agent keeps its review on the shared login. The note about a failed readiness review also kept up to 600 characters of the answer, 300 of an error, and the names of the groups, which are made from the headings of reports.
- **Differs:** nothing told an engine that this one call must leave nothing.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named six points.

- **An agent that has only Gemini or pi gets no review of agreed reports.** True, and it stands under over-block. We have looked at what Claude Code and Codex write; for the others nobody has. A report that cannot be taken back completely is the greater harm. An engine leaves the refusing list with one line, as soon as somebody shows that it writes nothing.
- **One provider is enough.** It still is: with Claude alone or with Codex alone the review works. The refusal is about a promise, not about a company.
- **Marked calls of Codex are not counted.** They are. The program reports its use in the answer itself, and our own record of each call takes it from there. Only the reading of the account's limit from saved sessions misses them, on agents without a pool of accounts.
- **A second try with Claude would be possible.** Not here. The review is approved for one model, and the answer of any other was already thrown away before this change. So the report was handed over for nothing.
- **Work is left over.** It has an owner and a date now: the names of groups in our store and the note supplied by an error are looked at by 31 December, before the triage is switched on. The builder keeps it as a commitment.
- **The evidence shows the switch, not the empty folder.** Right as it was written. The folders were looked at: Claude Code saved the invented question without the switch and nothing with it, also when the call failed. Codex saved nothing with the switch, in a call that worked and in one that failed; its databases were searched for the invented word too. The paper says so now.

**Simplest route.** One mark on the call, set where a report is handed over, and the switch each program already has.

### Framework generality

Claude Code and Codex honour the mark. Gemini, pi, the interactive pool, the last resort and both Gemini keys have no proven way and refuse. An agent that has only those reads no agreed report until such a way exists.

## Member: A command that nobody could read can be found again later, with the answer it got

- **Harm:** the hook answers for a command that nobody can check at that moment: yes when the command guard has nothing against it, otherwise no. Whether this answer was right can be judged only later, and then one has to find exactly that command. The log names only the session and the time; when a session runs several commands within seconds, that is a guess.
- **Smallest change:** the hook also writes a fingerprint: the time, the session, the answer with its fixed reason, the SHA-256 of the command and its length. With that, the command is found in the transcript of the session. The command is not written again.
- **Left out on purpose:** a page, a notice or a setting. Nobody has to look at this file from day to day. Who may read the transcript of a session is unchanged.

### Summary of the change

The hook text gains a function that hashes tool_input.command and appends one line with ts, sessionId, answer, reason, sha256 and bytes. The file is opened for appending, mode 0600; a link in place of the file itself is not followed. If it is already larger than 256 KiB, it is renamed to .older, provided the same file still lies there, and the line goes into a new file; whoever looks reads both.

### Decision-point inventory

No decision is added. The record permits nothing and changes no answer.

### 1. Over-block

Nothing is refused by this change.

### 2. Under-block

A question without a command, or with a session id of an unknown form, leaves no line. If another hook changed a command before the question, the fingerprint would not be found; none did in the trial.

### 3. Level-of-abstraction fit

Simplest sound route: the hook that gives the answer: only there the exact command is known at that moment.

### Framework generality

Only claude-code asks this hook. codex-cli, gemini-cli and the others have no such question and get no such record.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The line in the log of the watcher stays as it was. Other questions stay undecided and leave nothing.

### 6. External surfaces

A file on the machine, .instar/state/machine-local/unread-commands.jsonl, readable by its owner only. Backups, Git and the file pages leave that folder out.

### 7. Multi-machine posture

Each machine writes about its own sessions, because the transcript is there too. The file is not copied to another machine: without the transcript it says nothing. For a team: it names a session, never a person, and gives nobody access to a transcript.

### 8. Rollback cost

Revert the commit; the hook is written anew at the next update. The file stays and may be deleted.

### Conclusion

Each answer to an unread command can be judged later, and the command is still written in one place only. Without the change exactly one case fails, the new one: no fingerprint is there. It covers both answers, the size limit and a place that cannot be written.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One line for each answer, two files at most. Nobody is asked and nothing is repeated.

### Evidence pointers

one new case in tests/unit/permission-question-hook.test.ts, which writes the hook to disk and runs it as a program. Without the change exactly one case fails, the new one: no fingerprint is there. It covers both answers, the size limit and a place that cannot be written.

### Seen before

- **Searched:** the places that answer permission questions, the log of the watcher for open menus, and the records of sessions.
- **Found:** the hook already writes a line for its answer, without the command and without anything that would lead to it.
- **Differs:** the transcript of the session holds the exact command, for as long as Claude Code keeps transcripts.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named three points. It read the first version, which wrote down only a no; since then the hook on the main line also says yes, and the same line is written for both answers.

- **The size limit has no stated basis.** It has one now: a line is about 220 bytes, so one file holds more than a thousand answers, and the older file as many again. Questions of this kind come a few times a day at most. A burst that fills both files would be a fault of its own.
- **A missing fingerprint is not noticed.** It is. The hook writes a line for each of its answers in the ordinary log, as before this change. An answer in that log without a fingerprint is one that was lost, and it counts as "cannot be judged", never as right.
- **The tests do not show that the command can be found again.** The tests do not, the trial does: in a real session of Claude Code two refused commands were found again in the transcript by their fingerprint, each exactly once. It stands under evidence. A transcript that is gone leads nowhere, and the paper says so.

**Simplest route.** One more line in the hook that already gives the answer. A copy of the command would have been simpler to read and would have put private text in a second place.

### Second-pass review

**Reviewer:** echo-identity-and-security-levels, not the author
**Verdict:** PASS on the code

- The refusal goes out first, the new record has only the four agreed fields, and input that is cut inside a letter is read right.
- The reviewer asked for exact words about the size limit, about links and about the half second. They stand in the summary: only a link in place of the file itself is not followed, and the half second starts after the answer is written.
- For the second version, which also writes the line for a yes, the reviewer found that the line which passed the limit went into the older file. Now the full file is moved first and the line goes into the new one; a case with an oversized file and a single run proves it. The reviewer passed that head.
- The reviewer read the tests and did not run them. The runs stand below as evidence of their own.

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts, the text of one hook. Test file: one new case in tests/unit/permission-question-hook.test.ts, which writes the hook to disk and runs it as a program.

- **Harm removed.** The hook answers for a command that nobody can check at that moment: yes when the command guard has nothing against it, otherwise no. Whether this answer was right can be judged only later, and then one has to find exactly that command. The log names only the session and the time; when a session runs several commands within seconds, that is a guess.
- **Smallest change.** The hook also writes a fingerprint: the time, the session, the answer with its fixed reason, the SHA-256 of the command and its length. With that, the command is found in the transcript of the session. The command is not written again.
- **Left out on purpose.** A page, a notice or a setting. Nobody has to look at this file from day to day. Who may read the transcript of a session is unchanged.
- **Over-block and under-block.** Nothing more is refused than before.
- **Failure.** If the file cannot be written, nothing else changes and nothing is reported. That case then counts as one that cannot be judged. When the transcript of a session is gone, its fingerprint leads nowhere.
- **Does the server wait?** No. The hook is a program of its own. Its answer is out before it writes, and half a second after the answer it ends in any case.
- **Layer and authority.** No authority changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes about its own sessions, because the transcript is there too. The file is not copied to another machine: without the transcript it says nothing. For a team: it names a session, never a person, and gives nobody access to a transcript.
- **External surfaces.** A file on the machine, .instar/state/machine-local/unread-commands.jsonl, readable by its owner only. Backups, Git and the file pages leave that folder out.
- **Rollback.** Revert the commit; the hook is written anew at the next update. The file stays and may be deleted.
- LIVE: on with the installation; no setting is needed.

### Seen before

- **Searched:** the places that answer permission questions, the log of the watcher for open menus, and the records of sessions.
- **Found:** the hook already writes a line for its answer, without the command and without anything that would lead to it.
- **Differs:** the transcript of the session holds the exact command, for as long as Claude Code keeps transcripts.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named three points. It read the first version, which wrote down only a no; since then the hook on the main line also says yes, and the same line is written for both answers.

- **The size limit has no stated basis.** It has one now: a line is about 220 bytes, so one file holds more than a thousand answers, and the older file as many again. Questions of this kind come a few times a day at most. A burst that fills both files would be a fault of its own.
- **A missing fingerprint is not noticed.** It is. The hook writes a line for each of its answers in the ordinary log, as before this change. An answer in that log without a fingerprint is one that was lost, and it counts as "cannot be judged", never as right.
- **The tests do not show that the command can be found again.** The tests do not, the trial does: in a real session of Claude Code two refused commands were found again in the transcript by their fingerprint, each exactly once. It stands under evidence. A transcript that is gone leads nowhere, and the paper says so.

**Simplest route.** One more line in the hook that already gives the answer. A copy of the command would have been simpler to read and would have put private text in a second place.

### Framework generality

Only claude-code asks this hook. codex-cli, gemini-cli and the others have no such question and get no such record.
