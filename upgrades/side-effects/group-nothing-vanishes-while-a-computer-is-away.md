# Side-Effects Review — Group: chats and letters of an absent computer stay, and each project has one row

**Version / slug:** `group-nothing-vanishes-while-a-computer-is-away`

**Change class:** correction — corrects: observed: Chats from a slow computer could disappear during a refresh, and the reader could not tell whether the conversations still existed.; A project and its main chat could repeat the same name in the browser, and opening the project added a second heading for related chats.; A letter from one session to another was given up after a few minutes because the computer that had the conversation was away. — surface: The Conversations list on the dashboard. and the Projects list in web Conversations. and the letters between the sessions of one agent

1. **Harm, one per member:** (1) When one of several computers answered late, its chats vanished from the list while somebody was looking for one of them. Nothing said whether they were gone or only late. (2) The name of a project stood in the list twice, and it was hard to see which one opens the chat. A closed branch could hide where unread messages are. (3) When one computer was away and another had taken over, a letter to a conversation that had never run there was tried for a few minutes and then given up. The conversation never got it.
2. **Smallest change:** (1) The page asks for the last list that the server holds for the same reader and shows beside each of those chats when its computer was last checked. LIVE: to be looked at after the installation, that the saved time and the words Unread then disappear when the computer answers. (2) The main chat is the row of the project. An arrow beside it shows the other chats, each under the one it belongs to. The heading Projects still closes the whole section, as before. LIVE: to be looked at after the installation, on the installed dashboard at phone and computer width. (3) Such a letter waits within its own time limit. It is typed once when the conversation runs here, or goes on once to the computer that has the conversation again. LIVE: with the installation.
3. **Left out:** (1) A closed project leaves saved unread marks out of its total; opening the project shows them. (2) The flat list, the search and the Inbox are unchanged. No stored conversation and no right to see one changes. (3) No conversation is started by it, and no message goes to a person. The record a sender keeps of a letter to another computer is a change of its own.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Keep chats visible when a computer answers late | group-nothing-vanishes-while-a-computer-is-away.md | upgrades/side-effects/nothing-vanishes-while-a-computer-is-away.eli16.md |
| One row for each project in Conversations | group-nothing-vanishes-while-a-computer-is-away.md | upgrades/side-effects/nothing-vanishes-while-a-computer-is-away.eli16.md |
| A letter between sessions waits while its computer is away | group-nothing-vanishes-while-a-computer-is-away.md | upgrades/side-effects/nothing-vanishes-while-a-computer-is-away.eli16.md |

In `chats.js` the first marks the remembered rows with their time, and the second, which is built on the first, draws one row for each project. In `chats-model.js` both add to the model of the list in the same order. The page tests hold the cases of both. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each keeps something in sight that vanished or stood twice, and the two for the chat list are built on each other, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** The remembered rows keep their time and the words Unread then inside the new project rows; both change the same list, one after the other.
- **Which setting removes it?** For the chat list no setting is added. For the project rows no setting is added. For the waiting letters no setting is added.

## Side-effects questions

1. **Over-block:** A chat that was removed on the late computer can stand in the list until that computer answers. The preview under a project can come from one of its other chats, while the name always opens the main chat. A letter to a conversation that never runs again waits for its whole limit before its sender hears of it.
2. **Under-block:** A computer that has never supplied a list for this reader is still missing, and the page says that the list is incomplete. If the main chat is missing, no other chat takes its place; the list says when it is not complete. A letter that may have arrived is not sent a second time; its sender is told and looks.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The server chooses the rows for the signed-in reader. Signing out clears them from the page. A project row alone does not reveal a chat that the reader may not see. The other computer checks the signature and decides as for every letter. A stop by the owner holds it. See docs/signal-vs-authority.md.
5. **Interactions:** The remembered rows keep their time and the words Unread then inside the new project rows; both change the same list, one after the other. The page asks early once more in an ordinary round, so a late computer cannot use up the requests of the other chats. A question has its own link View question, so it can be seen without opening the arrow. A stop by the owner holds the letter and always wins.
6. **External surfaces:** The Conversations list says when a chat was last checked; The Projects view in web Conversations; None for a person; the sender of a letter reads one more kind of notice.
7. **Multi-machine posture:** The rows come from the list the server holds of the other computer for this reader. For the project rows the browser remembers open branches for each agent and each computer that answers, on this device. The letter is stored where it was written and goes on under the same number, signed as before; the other computer says if it has it already.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the chats of a late computer vanish for a while again. Nothing is stored in the browser. After a revert the earlier list with its double names returns. Nothing stored has to be repaired. After a revert a letter that waits at that moment is tried for a few minutes and then given up, with a notice to its sender.

## Framework generality

The chat list is the same page for every agent program. The project rows are the same page for every agent program. The waiting letters are handled by the server and are the same for every agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the seven planned cases fail; six of them on what they check, the seventh because it calls a part that is new. With it all 845 cases of the 26 named files pass, none skipped.
- Without the change exactly the nine planned cases of 129 fail. With it all 19263 cases of the 124 named files pass, none skipped.
- Without the change exactly the twelve planned cases fail. With it all cases of the 168 named files pass on Linux, and the twelve files that need a Mac pass there. The way back was tried with two message stores in one test and a stand-in for the network, not yet with two real computers.

## 6b. Operator-surface quality

The Conversations page changes; the pictures show it. The Projects view changes; the pictures show it. No page for the waiting letters changes.

## 6c. Delight the user

The list keeps its chats, and work that waits for a letter goes on by itself.

The pictures come from a real browser with invented content.

The Conversations list while one computer is late, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/chat-list-last-checked/before-390.png
- After: upgrades/side-effects/shots/chat-list-last-checked/after-390.png

- Before: upgrades/side-effects/shots/chat-list-last-checked/before-1280.png
- After: upgrades/side-effects/shots/chat-list-last-checked/after-1280.png

When the computer has answered: upgrades/side-effects/shots/chat-list-last-checked/fresh-390.png and upgrades/side-effects/shots/chat-list-last-checked/fresh-1280.png

The Projects view, 390 and 1280 points wide, dark and light, closed and open:

- Before: upgrades/side-effects/shots/one-row-per-project/before-390-dark-folded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-390-dark-folded.png

- Before: upgrades/side-effects/shots/one-row-per-project/before-390-dark-expanded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-390-dark-expanded.png

- Before: upgrades/side-effects/shots/one-row-per-project/before-390-light-folded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-390-light-folded.png

- Before: upgrades/side-effects/shots/one-row-per-project/before-390-light-expanded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-390-light-expanded.png

- Before: upgrades/side-effects/shots/one-row-per-project/before-1280-dark-folded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-1280-dark-folded.png

- Before: upgrades/side-effects/shots/one-row-per-project/before-1280-dark-expanded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-1280-dark-expanded.png

- Before: upgrades/side-effects/shots/one-row-per-project/before-1280-light-folded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-1280-light-folded.png

- Before: upgrades/side-effects/shots/one-row-per-project/before-1280-light-expanded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-1280-light-expanded.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The chat list asks early at most once in an ordinary round. The project rows use the reads that the page already makes. A waiting letter is looked at every two minutes, as before, until its limit ends it.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Keep chats visible when a computer answers late: 2026-12-29 #5662 "Quiet Telegram chats go under Agent work"; 2026-12-28 #5595 "Agent work stands together at the end of Chats"; 2026-12-30 #5704 "Older chats stay in the list when one computer answers late".
  - One row for each project in Conversations: 2026-12-27 #5417 "Conversations in the tree of their projects"; 2026-12-28 #5576 "Open projects and fold nested chat groups separately"; 2026-12-26 #5309 "A project row on the Work page shows with an arrow that it opens".
  - A letter between sessions waits while its computer is away: 2026-12-27 #5482 "An agent whose letter ended undelivered is told, also when it slept"; 2026-12-30 #5702 "A letter gets one more try shortly before the server gives it up"; 2026-12-27 #5460 "A letter that waited gets its second try".
- **Differs:** The page left the rows of a late computer out; now it shows them with their time. The heading of a project and its main chat stood one after the other; now they are one row. Reports waited already; now every letter to a conversation that is away does.

## Constitution check

Checked for each change by 31 December 2026 (one check for the chat list; one check for the project rows; one check for the waiting letters), every run completed; every point is answered in the member's record: One completed check for the chat list with two questions, both answered in the record, One completed check for the project rows with one question, about the saved choices, answered in the record, One completed check for the waiting letters, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/chat-list-last-checked/before-390.png, upgrades/side-effects/shots/chat-list-last-checked/after-390.png, upgrades/side-effects/shots/chat-list-last-checked/fresh-390.png, upgrades/side-effects/shots/chat-list-last-checked/before-1280.png, upgrades/side-effects/shots/chat-list-last-checked/after-1280.png, upgrades/side-effects/shots/chat-list-last-checked/fresh-1280.png, upgrades/side-effects/shots/one-row-per-project/before-390-dark-folded.png, upgrades/side-effects/shots/one-row-per-project/after-390-dark-folded.png, upgrades/side-effects/shots/one-row-per-project/before-390-dark-expanded.png, upgrades/side-effects/shots/one-row-per-project/after-390-dark-expanded.png, upgrades/side-effects/shots/one-row-per-project/before-390-light-folded.png, upgrades/side-effects/shots/one-row-per-project/after-390-light-folded.png, upgrades/side-effects/shots/one-row-per-project/before-390-light-expanded.png, upgrades/side-effects/shots/one-row-per-project/after-390-light-expanded.png, upgrades/side-effects/shots/one-row-per-project/before-1280-dark-folded.png, upgrades/side-effects/shots/one-row-per-project/after-1280-dark-folded.png, upgrades/side-effects/shots/one-row-per-project/before-1280-dark-expanded.png, upgrades/side-effects/shots/one-row-per-project/after-1280-dark-expanded.png, upgrades/side-effects/shots/one-row-per-project/before-1280-light-folded.png, upgrades/side-effects/shots/one-row-per-project/after-1280-light-folded.png, upgrades/side-effects/shots/one-row-per-project/before-1280-light-expanded.png, upgrades/side-effects/shots/one-row-per-project/after-1280-light-expanded.png. Before, the chat Orchard plans is missing, and one line says that some chats may be missing. After, it stands in the list with "Garden Laptop, Last checked Dec 29, 07:10 AM, Unread then". When the computer has answered, the note is gone and the number 3 stands there. The chats and the computer are invented. Before, each project stands under a flag with the label Unknown and a number of conversations, and an opened project shows its own name once more with the link Open project. After, Home Projects stands there once, with the newest message, "2 more chats" and an arrow. Opened, Garden follows, and Garden Calendar below it carries the number 2. Long names wrap instead of being cut. The heading Projects keeps its arrow. The outline around a chosen arrow touches the edge of Pin by a few points; both can be read. The two pages stand at different heights in the pictures, so at 1280 points Garden Calendar lies below the edge. The closed section is not in the pictures; it was tried in the browser and in the tests. The names are invented.

## Member: Keep chats visible when a computer answers late

- **Harm:** Chats from a slow computer could disappear during a refresh, leaving the reader unsure whether the conversations still existed.
- **Smallest change:** Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it.
- **Left out on purpose:** A closed project leaves saved unread marks out of its total. Open the project to see those marks.

### Summary of the change

Chats from a slow computer could disappear during a refresh, leaving the reader unsure whether the conversations still existed. Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it.

### Decision-point inventory

Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it. A computer with no saved list can still be missing. The page says when the list is incomplete.

### 1. Over-block

When there is no saved time, the page says Update time unknown. A fresh answer replaces the saved status.

### 2. Under-block

A closed project leaves saved unread marks out of its total. Open the project to see those marks.

### 3. Level-of-abstraction fit

Simplest sound route: The Conversations list on the dashboard.

### Framework generality

All engines use the same dashboard code.

### 4. Signal and authority

The server selects rows for the current reader. The browser keeps the list in memory and clears it at sign-out. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The web list uses the existing server response for a reader waiting on another computer. An older server can still return an ordinary list.

### 6. External surfaces

The Conversations list on the dashboard.

### 6b. Operator-surface quality

The list warns when a computer has not answered. A saved chat shows the computer name, the last check time and “Unread then”. Folded projects exclude these saved marks from the unread count. Response times depend on the computer and its connection.

### 6c. Delight the user

The Mini browser used sample chats at 390 and 1280 pixels. Before the change, Orchard plans disappeared when Garden Laptop did not answer. With the change, the saved chat stayed visible without a current unread number. At 390 pixels the time wrapped onto a second line and remained readable. After a simulated fresh answer, the warning and saved label disappeared and the unread count returned to 3 at both widths.

All six pictures were **opened by the reviewer**, Claude Builder Four, on December 30, 2026.

Before: upgrades/side-effects/shots/chat-list-last-checked/before-390.png

After: upgrades/side-effects/shots/chat-list-last-checked/after-390.png

Then, with a fresh answer: upgrades/side-effects/shots/chat-list-last-checked/fresh-390.png

Before: upgrades/side-effects/shots/chat-list-last-checked/before-1280.png

After: upgrades/side-effects/shots/chat-list-last-checked/after-1280.png

Then, with a fresh answer: upgrades/side-effects/shots/chat-list-last-checked/fresh-1280.png

### 7. Multi-machine posture

A computer with no saved list can still be missing. The page says when the list is incomplete.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it. The type check and all code rules passed on December 29.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. On installation, compare a saved list and a current one. Confirm that the saved time and Unread then disappear after the computer answers.

### Evidence pointers

tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-net-state.test.ts. The type check and all code rules passed on December 29.

### Seen before

- **Searched:** dashboard/console/chats-model.js, dashboard/console/chats.js, dashboard/console/net-state.js and the tests in tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-net-state.test.ts.
- **Found:** Chats from a slow computer could disappear during a refresh, leaving the reader unsure whether the conversations still existed.
- **Reused:** Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it.

### Constitution check

The review checked 113 standards and raised two questions.

Rule 57. A late computer can ask for a second look after each reply. For example, a 200 millisecond request in the test would cause five requests per second if the computer kept returning the same delay. A single earlier poll per ordinary round keeps that computer from consuming the shared allowance for the other chat reads. The poller continues to ask on its regular schedule and the reader can still refresh. The test covers a computer that stays late, another that answers and a page with no missing reply.

Live user verification. The review on December 29 covered code only. Before release, the reviewer must open the phone and desktop pictures. After installation, Dashboard Makeover will check Conversations on the installed page for the saved time, the historical unread mark and their removal on a current reply. The count of complete lists continues to exclude a list with a silent computer.

### Second-pass review

**Reviewer:** Claude Builder Four

**Verdict:** PASS on the code on December 29 and on the pictures on December 30, 2026.

The second reading checked the saved unread label, the exception for the open conversation and clearing that label after a fresh response. The first reading covered the time on each row, sign-out, the retry budget, quiet chats and the separation of saved hints from current unread counts.

Claude Builder Four approved the third revision on December 29 at 17:54 Pacific. Both tests now wait for the first row to appear before advancing the clock and check the exact number of requests. The dashboard files are unchanged.

The old version lacks repeatList. Its missing-method case cannot run there and provides no proof. The six other planned failures are the evidence for the change. Operations accepted this distinction on December 29.

There is no guarantee that a slow computer will answer within seconds. Folded projects exclude saved unread chats from their unread counts.

The whole-program type check passed for 54daa1f7b523 on main 6e8ac058 on December 29 (tray-1229175720).

All six pictures were **opened by the reviewer**, Claude Builder Four, on December 30, 2026.

Before: upgrades/side-effects/shots/chat-list-last-checked/before-390.png

After: upgrades/side-effects/shots/chat-list-last-checked/after-390.png

Then, with a fresh answer: upgrades/side-effects/shots/chat-list-last-checked/fresh-390.png

Before: upgrades/side-effects/shots/chat-list-last-checked/before-1280.png

After: upgrades/side-effects/shots/chat-list-last-checked/after-1280.png

Then, with a fresh answer: upgrades/side-effects/shots/chat-list-last-checked/fresh-1280.png

Tier 1. Runtime file: dashboard/console/chats-model.js, dashboard/console/chats.js, dashboard/console/net-state.js. Test file: tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-net-state.test.ts.

- **Harm removed.** Chats from a slow computer could disappear during a refresh, leaving the reader unsure whether the conversations still existed.
- **Smallest change.** Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it.
- **Left out on purpose.** A closed project leaves saved unread marks out of its total. Open the project to see those marks.
- **Over-block and under-block.** A closed project leaves saved unread marks out of its total. Open the project to see those marks.
- **Failure.** When there is no saved time, the page says Update time unknown. A fresh answer replaces the saved status.
- **Does the server wait?** One early retry uses the normal read budget. No response time is guaranteed.
- **Layer and authority.** The server selects rows for the current reader. The browser keeps the list in memory and clears it at sign-out. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A computer with no saved list can still be missing. The page says when the list is incomplete.
- **External surfaces.** The Conversations list on the dashboard.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: On installation, compare a saved list and a current one. Confirm that the saved time and Unread then disappear after the computer answers.

### Seen before

- **Searched:** dashboard/console/chats-model.js, dashboard/console/chats.js, dashboard/console/net-state.js and the tests in tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-net-state.test.ts.
- **Found:** Chats from a slow computer could disappear during a refresh, leaving the reader unsure whether the conversations still existed.
- **Reused:** Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it.

### Constitution check

The review checked 113 standards and raised two questions.

Rule 57. A late computer can ask for a second look after each reply. For example, a 200 millisecond request in the test would cause five requests per second if the computer kept returning the same delay. A single earlier poll per ordinary round keeps that computer from consuming the shared allowance for the other chat reads. The poller continues to ask on its regular schedule and the reader can still refresh. The test covers a computer that stays late, another that answers and a page with no missing reply.

Live user verification. The review on December 29 covered code only. Before release, the reviewer must open the phone and desktop pictures. After installation, Dashboard Makeover will check Conversations on the installed page for the saved time, the historical unread mark and their removal on a current reply. The count of complete lists continues to exclude a list with a silent computer.

### Framework generality

All engines use the same dashboard code.

## Member: One row for each project in Conversations

- **Harm:** In the sample, one main chat appeared twice, once as the project name and once as a chat. A folded branch can hide where unread messages are.
- **Smallest change:** Use the main chat as the project row. Give other chats a separate arrow and keep their parent relationships.
- **Left out on purpose:** The flat list, search and Inbox are unchanged. There is no change to stored conversations or access.

### Summary of the change

Match the main conversation by key and collect visible children under their own parents.

### Decision-point inventory

The project name, the arrows and the question link have separate actions.

### 1. Over-block

Opening a conversation does not automatically expand its project.

### 2. Under-block

The count excludes chats in the separate section for finished agent work.

### 3. Level-of-abstraction fit

Simplest sound route: Conversation list model and rendering in the browser.

### Framework generality

The browser uses the same project rows for all agent frameworks.

### 4. Signal and authority

No access rules change. A project key alone cannot reveal a hidden app chat. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A saved unread hint stays distinct from a current count. Pinning and opening a question remain separate actions.

### 6. External surfaces

The Projects view in web Conversations.

### 6b. Operator-surface quality

The main chat, arrow and question have separate targets at least 44 pixels wide and high in the sample. The browser checked their destinations or actions, keyboard expansion and restored branches. With the whole section folded, the question, simulated current chat and two unread messages remained visible after reload. Reopening brought back the other projects. The question preview at the top can shorten at phone width. The keyboard focus outline on the branch arrow comes close to the Pin control and can overlap its edge.

### 6c. Delight the user

These pictures compare only the Projects rows. The earlier page and the revised page are at different scroll positions. This comparison does not establish Inbox, Catch me up or installed behavior. The case without a main chat is covered by code and tests only.

1. Home Projects appears once. Its main chat never repeats below the arrow.
2. Garden opens to Garden Calendar. The unread count follows the branch.
3. A long title wraps and a project without an emoji keeps its name.
4. The question remains available when the project is folded.
5. The same invented chats appear at 390 and 1280 pixels in light and dark.

- Before: upgrades/side-effects/shots/one-row-per-project/before-390-light-folded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-390-light-folded.png
- Before: upgrades/side-effects/shots/one-row-per-project/before-390-light-expanded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-390-light-expanded.png
- Before: upgrades/side-effects/shots/one-row-per-project/before-390-dark-folded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-390-dark-folded.png
- Before: upgrades/side-effects/shots/one-row-per-project/before-390-dark-expanded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-390-dark-expanded.png
- Before: upgrades/side-effects/shots/one-row-per-project/before-1280-light-folded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-1280-light-folded.png
- Before: upgrades/side-effects/shots/one-row-per-project/before-1280-light-expanded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-1280-light-expanded.png
- Before: upgrades/side-effects/shots/one-row-per-project/before-1280-dark-folded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-1280-dark-folded.png
- Before: upgrades/side-effects/shots/one-row-per-project/before-1280-dark-expanded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-1280-dark-expanded.png

### 7. Multi-machine posture

The browser saves open branches separately for each agent and answering computer. Switching computers can bring up a different set of open branches.

### 8. Rollback cost

Revert the list rendering, model, styles, standard and accompanying tests together.

### Conclusion

A project appears once, with the chat tree available through its arrow. Nine planned failures on the earlier page. A browser comparison checks both sizes and themes.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No chat is deleted, renamed or moved by folding a project.

### Evidence pointers

tests/unit/console-chats-page.test.ts checks chat identity, hidden chats, saved unread hints, branching, ordering, questions, single conversations and the saved Projects section fold after a reload.. Nine planned failures on the earlier page. A browser comparison checks both sizes and themes.

### Seen before

A project heading and its main chat could appear one after the other with the same name.

### Constitution check

One completed review on December 31, 2026 at 12:31 Pacific checked 113 standards and raised one question about saved choices.

The browser keeps each open branch with the agent and answering computer. Two computers can supply different parts of the list when one is unavailable. Restoring the first computer’s open branches over the second list could open a different set of chats unexpectedly. Returning to the original computer restores its choices in that browser. This affects the reading position only. Chat relationships come from the shared list. The whole Projects heading keeps its existing browser preference across the change. The release notes describe both the scope of saved choices and the project preview.

### Second-pass review

**Reviewer:** echo-claude-builder-four reviewed the code and pictures. Design Standards separately reviewed the Projects rows.
**Verdict:** PASS on the code

The reviewer compared the restored Projects fold with the earlier page. A project with a question and the project with the selected chat remain visible when the section is folded. The browser saves open branches separately for each agent and answering computer. A saved unread hint from an unavailable computer does not contribute to the section total. A project without a main chat has a code test only. The code reviewer opened twelve of the 48 browser pictures, including the restored fold and its saved state. The test used invented data on a desktop browser and simulated Reading as the selected chat. No real phone was involved. The earlier and revised captures have different scroll positions. No picture shows an unavailable main chat or a bad state. When the main chat is missing or filtered, the row can omit a bad state visible on the folded heading. This is recorded for the next list change. Design Standards reviewed the following eight pairs on December 31, 2026 at both widths in light and dark and approved the project rows and the section fold. This covers only web Projects.

- Before: upgrades/side-effects/shots/one-row-per-project/before-390-light-folded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-390-light-folded.png
- Before: upgrades/side-effects/shots/one-row-per-project/before-390-light-expanded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-390-light-expanded.png
- Before: upgrades/side-effects/shots/one-row-per-project/before-390-dark-folded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-390-dark-folded.png
- Before: upgrades/side-effects/shots/one-row-per-project/before-390-dark-expanded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-390-dark-expanded.png
- Before: upgrades/side-effects/shots/one-row-per-project/before-1280-light-folded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-1280-light-folded.png
- Before: upgrades/side-effects/shots/one-row-per-project/before-1280-light-expanded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-1280-light-expanded.png
- Before: upgrades/side-effects/shots/one-row-per-project/before-1280-dark-folded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-1280-dark-folded.png
- Before: upgrades/side-effects/shots/one-row-per-project/before-1280-dark-expanded.png
- After: upgrades/side-effects/shots/one-row-per-project/after-1280-dark-expanded.png

Opening a conversation does not unfold its project automatically. The project count excludes chats in the separate section for finished agent work. The preview shows the newest message in the project, which can come from a different chat than the main chat that opens when you tap the row.

Tier 1. Runtime file: dashboard/console/chats.js, dashboard/console/chats-model.js, dashboard/console/console.css and docs/DESIGN-STANDARD.md. Test file: tests/unit/console-chats-page.test.ts checks chat identity, hidden chats, saved unread hints, branching, ordering, questions, single conversations and the saved Projects section fold after a reload..

- **Harm removed.** In the sample, one main chat appeared twice, once as the project name and once as a chat. A folded branch can hide where unread messages are.
- **Smallest change.** Use the main chat as the project row. Give other chats a separate arrow and keep their parent relationships.
- **Left out on purpose.** The flat list, search and Inbox are unchanged. There is no change to stored conversations or access.
- **Over-block and under-block.** A long title wraps. The project preview may describe a child chat.
- **Failure.** A missing main chat never substitutes a different conversation. Known chats can still be explored. An incomplete project list is identified.
- **Does the server wait?** The page uses the project and conversation reads it already makes.
- **Layer and authority.** No access rules change. A project key alone cannot reveal a hidden app chat. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The browser saves open branches separately for each agent and answering computer. Switching computers can bring up a different set of open branches.
- **External surfaces.** The Projects view in web Conversations.
- **Rollback.** Revert the list rendering, model, styles, standard and accompanying tests together.
- LIVE: To be looked at after the installation: open Projects on the installed dashboard, follow the main link and expand a branch at phone and desktop widths.

### Seen before

A project heading and its main chat could appear one after the other with the same name.

### Constitution check

One completed review on December 31, 2026 at 12:31 Pacific checked 113 standards and raised one question about saved choices.

The browser keeps each open branch with the agent and answering computer. Two computers can supply different parts of the list when one is unavailable. Restoring the first computer’s open branches over the second list could open a different set of chats unexpectedly. Returning to the original computer restores its choices in that browser. This affects the reading position only. Chat relationships come from the shared list. The whole Projects heading keeps its existing browser preference across the change. The release notes describe both the scope of saved choices and the project preview.

### Framework generality

The browser uses the same project rows for all agent frameworks.

## Member: A letter between sessions waits while its computer is away

### Three questions

1. **Harm removed, and how often:** on 30 December 2026 at 07:21 a second computer had just taken over from the one that was away. A letter to a conversation that had never run on the second computer was tried for a few minutes and then given up. The conversation never got it.
2. **Smallest change:** such a letter waits as a report already does today, within its own time limit. When the conversation runs here it is typed once. When its computer is back, the letter goes on to it once, under the same number, on the signed way that exists.
3. **Left out on purpose:** a line that says another computer has answered in between: the letter is typed as it is, because a letter between sessions is not a message of a person. Copies that came from another computer are not handed on. The record a sender keeps of a letter to another computer is a change of its own.

### What is known and what is inferred

- When it is not certain after a pass whether the other computer got the letter, there is no second pass and it is not typed here. The sender is told that it may have arrived and looks for itself.
- The letter waits no longer than its own limit: thirty minutes for information, two hours for a request, eight hours for a handoff. After that it is given up and the sender gets one notice.
- A letter whose conversation runs on no computer again before the limit is not delivered. Nothing starts that conversation, because this computer cannot know how its last session ended.
- The way back was tried with two message stores in one test and with a stand-in for the network, not yet with two real computers.
- The other computer decides for itself what it does with the letter, also whether it starts the conversation. A stop of the owner that is known only on this computer holds the letter here.

### What changes

- `src/messaging/wakeForMessage.ts`: a conversation that this computer knows only by its name in the topic list gets no start; the letter waits. A new question answers which reachable computer has the conversation now. It answers with none while a stop of the owner holds.
- `src/messaging/MessageRouter.ts`: a waiting letter goes on to that computer. If it certainly did not arrive, it waits here again. If that is not certain, also after a restart in the middle, it ends and the sender is told.
- `src/messaging/CrossMachineRelayQueue.ts`: says whether a letter may have arrived. Certain is only a connection that never came about, a signed refusal, or a refusing or starting server, at every address tried. A server that stopped waiting is not certain.
- `src/messaging/DeliveryRetryManager.ts`, `src/messaging/types.ts`, `src/commands/server.ts`: the words of the notice, one field, and the connection of the parts.

### 1. Over-block

A letter to a conversation that no computer will ever run again now waits for its whole limit before the sender hears of it, instead of a few minutes. The first answer already says that it waits and what for.

### 2. Under-block

A letter that may have arrived but did not is not sent again by itself; its sender is told.

### 3. Level-of-abstraction fit

In the place that already decides whether a letter waits or starts a conversation, and in the one queue between computers.

### 4. Signal vs authority compliance

No permission is touched. The other computer checks the signature and decides as for every letter.

### 4b. Judgment-point check

None by a model. Whether a letter goes on follows from records: who has the conversation, whether that computer is up, and whether a stop of the owner holds.

### 5. Interactions

Letters to conversations with a session of their own on this computer behave as before, also when that conversation was closed on purpose. Reports wait as before; they too go on to the computer that has the conversation. An unknown name is still refused at once. A stop of the owner always wins.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change. Work that waits for a letter goes on when the computer is back.

### Self-action
unbounded-self-action: none. A waiting letter is looked at every two minutes, as before, until its own limit ends it. It is handed on in one pass; only a pass that certainly reached nobody lets it wait again. No conversation is started and nothing is written to a person.

### Simplest robust route
simplestRobustRoute: The change rests on the standard No Silent Degradation: a letter that cannot be delivered is kept or its sender is told. Required outcome: a letter to a conversation whose computer is away arrives once when the conversation runs again, here or there, or its sender hears that it did not. Starting the conversation here is out: how it ended is not known here. A second store for such letters is out: the waiting of reports does the same. Failure prevented: a letter given up while the computer was only away. Guard: cases for a session that starts here, for the computer that comes back, for an answer lost on the way, for a restart in the middle, for a stop of the owner, and for the limit. The three limits are the existing ones of each kind of letter and are not changed; the measure behind them is that a sender still needs the answer in that time. The five network errors are those that come before anything is sent.

### 7. Multi-machine posture
machine-local BY DESIGN: The letter is stored on the computer where it was written, as before. On the way back it is copied under the same number; the receiving computer answers that it has it already when it does. machine-local-justification: physical-credential-locality, because each computer signs its letters with its own key and keeps its own store of them. Whether the computer is up is read from the shared list of computers.

### Team posture
Who may see: unchanged. Who may act: unchanged; only sessions of the same agent write such letters.

### 8. Rollback cost
Revert the commit. The record of a waiting letter gets one new field, `waitsForSession`, beside the existing mark `waitsForPlace`. It is removed when the letter is typed or handed on. After a revert a letter that waits at that moment is tried by the older version for a few minutes and then given up, with a notice to its sender. Nothing has to be checked before a revert.

### Seen before

- **Searched:** earlier changes to letters for sleeping, closed and renamed conversations, by file and by meaning
- **Found:** a report already waits for a sleeping conversation, and a letter to a closed one waits for a free place; both use one mark in the record of the letter
- **Differs:** those need a session record on this computer. After another computer has taken over there is none.

### Constitution check

One run on 30 December 2026: 113 standards checked, eight remarks. Two changed the code, one changed these papers, five are kept with a reason.
- Verify the State, Not Its Symbol: taken. A server that stops waiting (408) may have stored the letter. It now counts as "may have arrived", with a case of its own. The other refusals (4xx) and a starting server (503) are given before a letter is stored.
- Bounded Blast Radius: taken. The list of letters handed on was only needed during the read after a start and now ends with it.
- Cross-Machine Coherence Under Degraded Conditions: the words here were too broad and are now exact. Within one pass a letter goes to each address of the computer, always under the same number, and the receiving computer answers that it has it already. That is how letters travel today. What does not happen after an unclear pass is a second pass, or a typing on this computer.
- Judgment Within Floors: kept. The limits belong to the kinds of letters and exist today; this change only lets such a letter live until its limit instead of a few minutes. At the end its writer is told and can decide.
- No Unbounded Loops: kept. The look every two minutes exists for waiting letters. It reads records on this computer and sends nothing while no computer has the conversation; the limit of the letter ends it after at most 240 looks.
- A Refusal Stays a Refusal: kept. A signed refusal concerns this one delivery, for example a clock that is off. The letter was accepted here, so it waits here within its limit and its writer hears the end. It goes only to the computer that has the conversation.
- Always a Multi-Machine Entity: kept. Where letters are stored does not change here. A second store of the same letter on another computer is what could deliver it twice.
- A Directive Holds Until Superseded or Done: kept. This is the rule that exists for every letter: a stop ends when the owner writes in that conversation again. This change only asks it in one more place.

### Second-pass review

**Reviewer:** Echo Bugs (non-author) read the whole change from the commit. In the first version it found three gaps: an answer that is not clear was taken for not arrived, a restart in the middle was not thought of, and a stop known only on this computer was not asked for. All three are repaired, with cases. After the constitution check two more places changed, and it read that difference too. CODE PASS (30 December 2026) for the final version.
