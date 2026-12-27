# Side-Effects Review — Group: answer in a row, put a question off, and put finished work away in the Inbox

**Version / slug:** `group-an-inbox-that-empties`

**Change class:** capability — ladder: not applicable: the owner alone sorts the Inbox for own eyes and can undo it at once, no model decides and nothing acts by itself

1. **Harm, one per member:** (1) Whoever has several open questions answers one, goes back to the list, looks for the next and opens it. The page also gave no sign whether the answer had arrived before one went away. (2) A question the owner cannot answer today stands on top of the Inbox all the same, above the ones that can be answered now. The only ways to make it go were to answer it too early or to look past it each time. (3) A finished project keeps its place among the running ones in the Inbox. The owner reads past it each time and cannot say “seen, put it away” without losing it.
2. **Smallest change:** (1) In the Inbox view an open question gets one more button above the field: “Send and next”, or “Send and return” for the last one. The page moves on only when the answer was delivered. LIVE: on with the installation. (2) A question in the Inbox gets “Remind me”: it moves to “Later” and comes back tomorrow at 9 AM or at a chosen time; “Undo” brings it back at once. It uses the store that already carries what was read between the machines. LIVE: on with the installation. (3) Conversations whose project is finished and checked stand under “Done”; “Settle” puts one away into “Settled”, where a search finds it, and “Undo” brings it back. It uses the choice store of the change before it and the record of finished projects. LIVE: on with the installation.
3. **Left out:** (1) The ordinary Send stays and does not leave the conversation. The list of questions, its order and the way a message is sent and saved stay as they are. (2) The list outside the Inbox and the phone apps still count questions that were put off. Approvals and questions with rules of their own have no “Remind me” yet. (3) The phone apps do not have the two sections. The list holds at most a hundred closings of the last 30 days; older ones stay in the ordinary list.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Open questions can be answered one after the other | group-an-inbox-that-empties.md | upgrades/side-effects/an-inbox-that-empties.eli16.md |
| A question can be put off and comes back by itself | group-an-inbox-that-empties.md | upgrades/side-effects/an-inbox-that-empties.eli16.md |
| Finished conversations can be put away and found again | group-an-inbox-that-empties.md | upgrades/side-effects/an-inbox-that-empties.eli16.md |

All three change dashboard/console/chats.js and tests/unit/console-chats-page.test.ts, S1644 and S1646 also dashboard/console/needs-strip.js, S1646 and S1647 also src/core/ConversationReadMarkers.ts, src/server/routes.ts and src/data/awareness/needs-you-list.md; each was built on the one before. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all three empty the Inbox: one answers open questions in a row, one puts a question off until later, and one puts finished work away, and each stands on the one before. One test run serves them. The last can be undone alone; an earlier one only together with those that stand on it.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S1647 keeps its choices in the store that S1646 adds for the Inbox; otherwise no member reads what another one writes.
- **Which setting removes it?** For the button a revert does. For putting off a revert does. For putting finished work away a revert does.

## Side-effects questions

1. **Over-block:** If two links point to the same conversation in an unclear way, the button does not appear and only Send is there. A question that was put off is out of the Inbox until its time, also when it has become more urgent without a change of its text; the count beside Later stays in sight. If the list of projects cannot be read completely, Done and Settled do not appear and every loaded conversation stays in the ordinary list.
2. **Under-block:** A machine with an older version shows such a question as before. A machine with an older version shows a settled conversation as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The button sends what the person wrote, once; it approves and closes no question. Only a dashboard sign-in of the owner may put a question off; the choice hides it from the owner’s own Inbox and allows nothing. Only a dashboard sign-in of the owner may put a conversation away; the project and its record do not change. See docs/signal-vs-authority.md.
5. **Interactions:** each stands on the one before: S1646 adds the choice store for the Inbox, and S1647 keeps its own kind of choice in the same store. The saved messages already report whether one was accepted, and the button waits for that report. What counts as read is not touched: the new choice stands beside it in the same store. If anything about Later cannot be read or kept, all questions are shown and the page says so. A new or unread message, an open question, an open card or a reopened project brings a settled conversation back to its ordinary place.
6. **External surfaces:** Above the field of an open question stand one line with the next conversation and one button; the ordinary Send is drawn quiet beside it; Each question in the Inbox that can wait has one more button, and the list Later stands beside Needs you with its count; In the Inbox two sections, Done and Settled, stand beside Working and Waiting; one new request, POST /work/projects/settle, keeps the choice.
7. **Multi-machine posture:** The order comes from the list this browser shows, which covers all machines the page can read. The choice reaches the owner’s other machines on the way that carries what was read; if two machines hold different choices of the same moment, the question is shown on both. The choice to put a conversation away travels on the same way, and in the same doubt it is shown on both machines.
8. **Rollback cost:** revert the commit. The button goes; no stored data changes. All questions are shown again; kept choices are ignored by the older version. All conversations are shown as before.

## Framework generality

The page speaks with the server, not with a framework. The Inbox shows the same questions whatever framework a session runs on. A finished project reads the same for every engine.

## Self-action

unbounded-self-action: no job is added; a question that was put off is shown again when its time has passed, and the page takes one short notice away after four seconds.

## Tests

- Send and next: joined with main, all 728 cases of the 26 named files pass, none skipped. Without the change exactly the seven planned cases fail.
- A question put off: without the change but with the new tests, joined with main, on the Mac mini on 27 December 2026, 145 of 152 cases of the five test files pass and exactly seven fail. With it all 1,040 cases of the 55 named files pass, taken over three runs, none skipped; two cases that were red in the first of them had a cause in a shared test helper, which was repaired.
- Finished work put away: without the change but with the new tests, joined with main, 198 of 203 cases of the eight test files pass and exactly the five planned ones fail. With it, on 27 December 2026, all 6,141 cases of the 346 named files pass (5,021 unit, 845 integration, 275 end to end); 13 more are switched off in main itself.

## 6b. Operator-surface quality

The full-width button is the only filled one, and Send is quiet beside it. The question leads, “Remind me” stands quietly beside it, and Later is one line until it is opened. Agent proposes, operator approves: only the owner moves a question, no agent can. “Settle” and “Undo” stand quietly beside the conversation they belong to, and the search stands in Settled only.

## 6c. Delight the user

Whoever opens the Inbox sees what can be done now, answers it in a row, and nothing that was put away is lost.

The pictures come from a real browser with invented content.

An answer to an open question. Phone:

Before: upgrades/side-effects/shots/send-and-next/before-390.png
After: upgrades/side-effects/shots/send-and-next/after-draft-390.png
After, waiting for the delivery: upgrades/side-effects/shots/send-and-next/after-waiting-390.png
After, not sent: upgrades/side-effects/shots/send-and-next/after-refused-390.png
After, a next question without a name: upgrades/side-effects/shots/send-and-next/after-longnext-390.png

The three further pictures show states that did not exist before.

An answer to an open question. Computer:

Before: upgrades/side-effects/shots/send-and-next/before-1280.png
After: upgrades/side-effects/shots/send-and-next/after-draft-1280.png
After, waiting for the delivery: upgrades/side-effects/shots/send-and-next/after-waiting-1280.png
After, not sent: upgrades/side-effects/shots/send-and-next/after-refused-1280.png
After, a next question without a name: upgrades/side-effects/shots/send-and-next/after-longnext-1280.png

The three further pictures show states that did not exist before.

The questions in the Inbox. Phone:

Before: upgrades/side-effects/shots/question-later/before-inbox-390.png
After: upgrades/side-effects/shots/question-later/after-button-390.png

One question is put off and two stay: upgrades/side-effects/shots/question-later/after-second-390.png. Later with Change open: upgrades/side-effects/shots/question-later/after-change-390.png. After Undo: upgrades/side-effects/shots/question-later/after-undo-390.png. A question whose text changed is back: upgrades/side-effects/shots/question-later/after-revised-390.png.

The questions in the Inbox. Computer:

Before: upgrades/side-effects/shots/question-later/before-inbox-1280.png
After: upgrades/side-effects/shots/question-later/after-button-1280.png

One question is put off and two stay: upgrades/side-effects/shots/question-later/after-second-1280.png. Later with Change open: upgrades/side-effects/shots/question-later/after-change-1280.png. After Undo: upgrades/side-effects/shots/question-later/after-undo-1280.png. A question whose text changed is back: upgrades/side-effects/shots/question-later/after-revised-1280.png.

Finished work in the Inbox. Phone:

Before: upgrades/side-effects/shots/settled-work/before-inbox-390.png
After: upgrades/side-effects/shots/settled-work/after-done-390.png

Put away, with Undo: upgrades/side-effects/shots/settled-work/after-settled-390.png. Found by the search: upgrades/side-effects/shots/settled-work/after-search-390.png. The list of projects could not be read completely: upgrades/side-effects/shots/settled-work/after-incomplete-390.png.

Finished work in the Inbox. Computer:

Before: upgrades/side-effects/shots/settled-work/before-inbox-1280.png
After: upgrades/side-effects/shots/settled-work/after-done-1280.png

Put away, with Undo: upgrades/side-effects/shots/settled-work/after-settled-1280.png. Found by the search: upgrades/side-effects/shots/settled-work/after-search-1280.png. The list of projects could not be read completely: upgrades/side-effects/shots/settled-work/after-incomplete-1280.png.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or retry; the page adds one timer that takes a short notice away after four seconds. The button sends once and waits for the delivery report that the page already gets. Each choice ends by itself with its time, with Undo or with a change of the question. The finished ones are read with the list of projects the page already asks for.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The list of questions already handed its links to the page, and the page used them only for the way back. The store of what was read already travelled between the machines; it now carries one more kind of entry. The record already named the closings with a checked result; the Inbox did not read it.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the button; one run for putting a question off; one run for putting finished work away), every run completed; every point is answered in the member's record: One completed run, three possible points, all answered in the record of the change, One completed run on 27 December 2026, 113 standards, two possible points, both answered in the record of the change, One completed run on 27 December 2026, 113 standards, three possible points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/send-and-next/before-390.png, upgrades/side-effects/shots/send-and-next/after-draft-390.png, upgrades/side-effects/shots/send-and-next/after-waiting-390.png, upgrades/side-effects/shots/send-and-next/after-refused-390.png, upgrades/side-effects/shots/send-and-next/after-longnext-390.png, upgrades/side-effects/shots/send-and-next/before-1280.png, upgrades/side-effects/shots/send-and-next/after-draft-1280.png, upgrades/side-effects/shots/send-and-next/after-waiting-1280.png, upgrades/side-effects/shots/send-and-next/after-refused-1280.png, upgrades/side-effects/shots/send-and-next/after-longnext-1280.png, upgrades/side-effects/shots/question-later/before-inbox-390.png, upgrades/side-effects/shots/question-later/after-button-390.png, upgrades/side-effects/shots/question-later/after-second-390.png, upgrades/side-effects/shots/question-later/after-change-390.png, upgrades/side-effects/shots/question-later/after-undo-390.png, upgrades/side-effects/shots/question-later/after-revised-390.png, upgrades/side-effects/shots/question-later/before-inbox-1280.png, upgrades/side-effects/shots/question-later/after-button-1280.png, upgrades/side-effects/shots/question-later/after-second-1280.png, upgrades/side-effects/shots/question-later/after-change-1280.png, upgrades/side-effects/shots/question-later/after-undo-1280.png, upgrades/side-effects/shots/question-later/after-revised-1280.png, upgrades/side-effects/shots/settled-work/before-inbox-390.png, upgrades/side-effects/shots/settled-work/after-done-390.png, upgrades/side-effects/shots/settled-work/after-settled-390.png, upgrades/side-effects/shots/settled-work/after-search-390.png, upgrades/side-effects/shots/settled-work/after-incomplete-390.png, upgrades/side-effects/shots/settled-work/before-inbox-1280.png, upgrades/side-effects/shots/settled-work/after-done-1280.png, upgrades/side-effects/shots/settled-work/after-settled-1280.png, upgrades/side-effects/shots/settled-work/after-search-1280.png, upgrades/side-effects/shots/settled-work/after-incomplete-1280.png. Before: the conversation “Garden bed” with the answer “Friday, please.” in the field and Send as the filled button. After: the line “Next up after delivery” with the next conversation, and a filled button “Send and next” over the full width; while it waits the line says “Waiting for delivery. Your draft is here.” and the button is dimmed; when the answer could not be sent the text stays and the button says “Retry and go to next”; a long question wraps over three lines. Nothing is cut off or overlaps at either width. Inbox before: three questions, each with “Open details” only. After: each has “Remind me”; one that was put off is gone from the list, and under it stand “Later · 1”, the sentence when it returns and “Undo”. Later shows its time, three hours, tomorrow at 9 AM or a time of one’s own. After Undo and after a changed text all three are there again. Nothing is cut off or overlaps at either width. Inbox before: no place for finished work; the frame of “Remind me” is incomplete in this picture and complete in the After pictures. After: “Done 2” opens a list with “Settle” beside each conversation; then the line “Bird house is in Settled.” with “Undo”, the section “Settled 2” with its search field, one hit for “bread”, and, when the projects cannot be read completely, the sentence “Project updates are incomplete. Loaded chats are in Recent.” Nothing is cut off or overlaps at either width.

## Member: Send and next: answer open questions one after the other

- **Harm:** whoever has several open questions answers one, goes back to the list, looks for the next and opens it. The page also gave no sign whether the answer had arrived before one went away.
- **Smallest change:** in the Inbox view an open question gets one more button above the field: "Send and next", or "Send and return" for the last one. The page moves on only when the answer was delivered.
- **Left out on purpose:** the ordinary Send stays and does not leave the conversation. The list of questions, its order and the way a message is sent and saved stay as they are.

### Summary of the change

chats.js reads the open questions in the order shown, sends through the saved messages as before and moves on when the matching answer is delivered. chats-model.js keeps the state of a delivery beside its words. needs-strip.js hands over the words of each question, so that the next one can be named also when its conversation is missing from the list.

### Decision-point inventory

One, by fixed rules: was this answer delivered? The number of the request and the conversation must match. No text is interpreted and no model is asked.

### 1. Over-block

Where it is not clear which question a conversation belongs to, the button is not offered. Send works as always.

### 2. Under-block

None known. Without a confirmed delivery the page never moves on.

### 3. Level-of-abstraction fit

Simplest sound route: the page that holds the text and sees the delivery.

### Framework generality

The page speaks with the server, not with a framework. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

None beyond the page. The button sends what the person wrote, once, and changes the address in the browser. It approves and closes no question. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands on the repair that lets a plain Telegram text count as delivered. A stop or pause word empties the field and stays, without a warning. An answer that is still on its way shows "Sending…".

### 6. External surfaces

In the Inbox view, above the field of an open question: one line that names the next conversation, and one button over the full width. The ordinary Send is drawn quiet beside it.

### 6b. Operator-surface quality

The new button stands directly above the field, over the full width, 48 pixels high. The line above it names the next conversation. A refusal says what happened and that the text is still there. No id and no command is shown, and nothing runs off the side at 390 or 1280 pixels.

### 6c. Delight the user

Whoever has several questions answers them in a row and never wonders whether the last answer arrived.

1. Clear visual hierarchy: the question, then what comes next, then the button, then the field.
2. One obvious next action: the full-width button is the only filled one; Send is quiet beside it.
3. Calm spacing and type: the line uses the type of the other small lines on the page.
4. No internal ids or raw formatting: plain words only.
5. Polish matched across surfaces: phone and computer show the same line and the same button.

The pictures come from the real page in a real browser, against a small server with invented conversations.

- Before: upgrades/side-effects/shots/send-and-next/before-390.png

![Before. Phone](shots/send-and-next/before-390.png)

- Before: upgrades/side-effects/shots/send-and-next/before-1280.png

![Before. Computer](shots/send-and-next/before-1280.png)

- After: upgrades/side-effects/shots/send-and-next/after-draft-390.png

![After. Phone](shots/send-and-next/after-draft-390.png)

- After: upgrades/side-effects/shots/send-and-next/after-draft-1280.png

![After. Computer](shots/send-and-next/after-draft-1280.png)

- After, waiting for the delivery: upgrades/side-effects/shots/send-and-next/after-waiting-390.png

![After, waiting for the delivery. Phone](shots/send-and-next/after-waiting-390.png)

- After, waiting for the delivery: upgrades/side-effects/shots/send-and-next/after-waiting-1280.png

![After, waiting for the delivery. Computer](shots/send-and-next/after-waiting-1280.png)

- After, not sent: upgrades/side-effects/shots/send-and-next/after-refused-390.png

![After, not sent. Phone](shots/send-and-next/after-refused-390.png)

- After, not sent: upgrades/side-effects/shots/send-and-next/after-refused-1280.png

![After, not sent. Computer](shots/send-and-next/after-refused-1280.png)

- After, the next one named by a long question: upgrades/side-effects/shots/send-and-next/after-longnext-390.png

![After, the next one named by a long question. Phone](shots/send-and-next/after-longnext-390.png)

- After, the next one named by a long question: upgrades/side-effects/shots/send-and-next/after-longnext-1280.png

![After, the next one named by a long question. Computer](shots/send-and-next/after-longnext-1280.png)

### 7. Multi-machine posture

The order comes from the list this browser shows, which covers all machines the page can read. Nothing is stored on a server.

### 8. Rollback cost

Revert the commit. No stored data changes.

### Conclusion

Several questions can be answered in one go, and the page never leaves before an answer has arrived. Nothing was counted. The way back to the list and into the next question was seen on the page.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One tap sends once. There is no loop and no timer that sends.

### Evidence pointers

tests/unit/console-chats-page.test.ts. Nothing was counted. The way back to the list and into the next question was seen on the page.

### Seen before

- **Searched:** the page, the list of open questions, the saved messages, and earlier changes.
- **Found:** the list of questions already hands its links to the page, in the order shown; the saved messages already report whether one was accepted.
- **Not a repeat:** main has no such button; seven new cases show it.
- **Honest limit:** shown in a real browser with invented answers, not on a live agent yet.

### Constitution check

One completed run, 113 standards, three possible points, answered here; the code stays.

- **"Not applicable" on the ladder.** The ladder is for abilities that act by themselves and earn more trust step by step. This button sends one answer that a person has just written, when that person taps it, as Send already does. It decides nothing, so there is nothing to be promoted. That a tap is needed is not used as an excuse for something that otherwise acts alone: there is no such part.
- **Nothing is counted.** Right, and the record says so. Whether an answer was delivered is not left to impression: each answer has its own state on the page (sending, delivered, refused, not known), and the cases check each of them. How often the button is used is not measured; we do not claim that it saves time.
- **Whose question is shown.** The words of a question come from the same answer of the server that fills the "Needs you" list on this page, after the same choice of rows. Whoever does not get a question there does not get its words here either. No new request is made and no conversation is opened to find a name.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole difference on 27 December 2026.

**Verdict:** PASS on the code

1. The composer part of chats.js was read whole, with the lines of chats-model.js and every place that refreshes the question: the list of saved messages, new rows of the history and the events of a delivery.
2. The page moves on only when the delivery is confirmed, the text is unchanged and the person is still on the same question. A double tap sends once. A changed text is never emptied or sent as the saved one.
3. On a refusal the text and the place stay, with "Retry". On an unknown delivery the page stays, says so and sends nothing more. While an answer is on its way it says "Sending…". A stop or pause word empties the field and stays, without a warning.
4. A first reading sent the change back: with the real answer to a Telegram text it would never have moved on. That is repaired by the change this one stands on. The later versions were read as well: a quieter Send, and the question as the name of the next conversation when that is missing from the list. It is put in as plain text, so the words of a question can never become part of the page; an empty one falls back to "Next question". The reader ran no tests.

**Pictures reviewed (Dashboard Makeover, which did not write the change):** before-390.png, after-draft-390.png, after-waiting-390.png, after-refused-390.png, after-longnext-390.png, before-1280.png, after-draft-1280.png, after-waiting-1280.png, after-refused-1280.png and after-longnext-1280.png, opened by the reviewer of the pictures on 27 December 2026: PASS. A first look asked for a quiet Send beside the main action; it is there. In the last look a question of 120 characters stands readable in three lines at 390 and two at 1280, with the draft and both buttons in view. The conversations in them are invented.

Tier 1. Runtime file: dashboard/console/chats.js, dashboard/console/chats-model.js, dashboard/console/needs-strip.js. Test file: tests/unit/console-chats-page.test.ts.

- **Harm removed.** Whoever has several open questions answers one, goes back to the list, looks for the next and opens it. The page also gave no sign whether the answer had arrived before one went away.
- **Smallest change.** In the Inbox view an open question gets one more button above the field: "Send and next", or "Send and return" for the last one. The page moves on only when the answer was delivered.
- **Left out on purpose.** The ordinary Send stays and does not leave the conversation. The list of questions, its order and the way a message is sent and saved stay as they are.
- **Over-block and under-block.** Over-block: if two links point to the same conversation in an unclear way, the button does not appear and only Send is there. Under-block: none.
- **Failure.** On a refusal the text and the place stay. On an unknown delivery the page says so and sends nothing more by itself.
- **Does the server wait?** No.
- **Layer and authority.** None beyond the page. The button sends what the person wrote, once, and changes the address in the browser. It approves and closes no question. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The order comes from the list this browser shows, which covers all machines the page can read. Nothing is stored on a server.
- **External surfaces.** In the Inbox view, above the field of an open question: one line that names the next conversation, and one button over the full width. The ordinary Send is drawn quiet beside it.
- **Rollback.** Revert the commit. No stored data changes.
- LIVE: on with the installation.

### Seen before

- **Searched:** the page, the list of open questions, the saved messages, and earlier changes.
- **Found:** the list of questions already hands its links to the page, in the order shown; the saved messages already report whether one was accepted.
- **Not a repeat:** main has no such button; seven new cases show it.
- **Honest limit:** shown in a real browser with invented answers, not on a live agent yet.

### Constitution check

One completed run, 113 standards, three possible points, answered here; the code stays.

- **"Not applicable" on the ladder.** The ladder is for abilities that act by themselves and earn more trust step by step. This button sends one answer that a person has just written, when that person taps it, as Send already does. It decides nothing, so there is nothing to be promoted. That a tap is needed is not used as an excuse for something that otherwise acts alone: there is no such part.
- **Nothing is counted.** Right, and the record says so. Whether an answer was delivered is not left to impression: each answer has its own state on the page (sending, delivered, refused, not known), and the cases check each of them. How often the button is used is not measured; we do not claim that it saves time.
- **Whose question is shown.** The words of a question come from the same answer of the server that fills the "Needs you" list on this page, after the same choice of rows. Whoever does not get a question there does not get its words here either. No new request is made and no conversation is opened to find a name.

### Framework generality

The page speaks with the server, not with a framework. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

## Member: A question in the Inbox can be put off until later

- **Harm:** a question the owner cannot answer today stands on top of the Inbox all the same, above the ones that can be answered now. The only ways to make it go were to answer it too early or to look past it each time.
- **Smallest change:** it uses the store that already carries what the owner has read between the machines. One new request to the server; no new file of data, no new setting, no job and no model call.
- **Left out on purpose:** the list outside the Inbox and the phone apps still count questions that were put off. A machine with an older version shows such a question as before.

### Summary of the change

needsRoutes.ts gives each exact question a key made from its content and sorts the answer for the Inbox into now and later. ConversationReadMarkers.ts keeps the choice and carries it to the other machines. needs-strip.js draws the button, the list Later, Change and Undo; chats.js switches this on only for the Inbox.

### Decision-point inventory

Whether a question is shown now or later: only by the choice of the owner for exactly this text, and by the clock.

### 1. Over-block

A question that was put off is out of the Inbox until its time, also when it has become more urgent without a change of its text. The count beside Later stays in sight, and the list outside the Inbox still shows it.

### 2. Under-block

Approvals and other questions with their own rules have no “Remind me” yet; they stay in the list as before.

### 3. Level-of-abstraction fit

Simplest sound route: in the server’s one read of the open questions, so every page of the Inbox gets the same answer.

### Framework generality

The Inbox of the dashboard shows the questions that need the owner. Until now each of them stayed on top until it was answered.

### 4. Signal and authority

Only a dashboard sign-in of the owner may change it. The choice hides a question from the owner’s own Inbox and allows nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added; the owner chooses.

### 5. Interactions

What counts as read is not touched: the new choice stands beside it in the same store and is left out when old markers are tidied up. The plain list of open questions and its count do not change.

### 6. External surfaces

The Inbox of Conversations on the dashboard.

### 6b. Operator-surface quality

The Inbox has one task: see what needs me and answer it. “Remind me” is a quiet second choice beside the question; answering stays the first. No number of a record and no name of a setting is on it. Agent proposes, operator approves: only the owner moves a question, no agent can.

### 6c. Delight the user

What cannot be answered today is out of the way and comes back by itself. The pictures come from a real browser with invented questions.

1. Clear visual hierarchy: the question leads, “Remind me” stands quietly beside it.
2. One obvious next action: answer the question, or put it off with one tap.
3. Calm spacing and type: Later is one line until it is opened.
4. No internal ids or raw formatting: times are shown as day and hour.
5. In a narrow window every button can be reached and nothing runs out of the page.

The button on a question, wide

- Before: upgrades/side-effects/shots/question-later/before-inbox-1280.png

![Before: The button on a question, wide](shots/question-later/before-inbox-1280.png)

- After: upgrades/side-effects/shots/question-later/after-button-1280.png

![After: The button on a question, wide](shots/question-later/after-button-1280.png)

Later with Change open, wide

- Before: upgrades/side-effects/shots/question-later/before-inbox-1280.png

![Before: Later with Change open, wide](shots/question-later/before-inbox-1280.png)

- After: upgrades/side-effects/shots/question-later/after-change-1280.png

![After: Later with Change open, wide](shots/question-later/after-change-1280.png)

After Undo, wide

- Before: upgrades/side-effects/shots/question-later/before-inbox-1280.png

![Before: After Undo, wide](shots/question-later/before-inbox-1280.png)

- After: upgrades/side-effects/shots/question-later/after-undo-1280.png

![After: After Undo, wide](shots/question-later/after-undo-1280.png)

A revised question is back at once, wide

- Before: upgrades/side-effects/shots/question-later/before-inbox-1280.png

![Before: A revised question is back at once, wide](shots/question-later/before-inbox-1280.png)

- After: upgrades/side-effects/shots/question-later/after-revised-1280.png

![After: A revised question is back at once, wide](shots/question-later/after-revised-1280.png)

A second question of the same conversation stays, wide

- Before: upgrades/side-effects/shots/question-later/before-inbox-1280.png

![Before: A second question of the same conversation stays, wide](shots/question-later/before-inbox-1280.png)

- After: upgrades/side-effects/shots/question-later/after-second-1280.png

![After: A second question of the same conversation stays, wide](shots/question-later/after-second-1280.png)

The button on a question, narrow

- Before: upgrades/side-effects/shots/question-later/before-inbox-390.png

![Before: The button on a question, narrow](shots/question-later/before-inbox-390.png)

- After: upgrades/side-effects/shots/question-later/after-button-390.png

![After: The button on a question, narrow](shots/question-later/after-button-390.png)

Later with Change open, narrow

- Before: upgrades/side-effects/shots/question-later/before-inbox-390.png

![Before: Later with Change open, narrow](shots/question-later/before-inbox-390.png)

- After: upgrades/side-effects/shots/question-later/after-change-390.png

![After: Later with Change open, narrow](shots/question-later/after-change-390.png)

After Undo, narrow

- Before: upgrades/side-effects/shots/question-later/before-inbox-390.png

![Before: After Undo, narrow](shots/question-later/before-inbox-390.png)

- After: upgrades/side-effects/shots/question-later/after-undo-390.png

![After: After Undo, narrow](shots/question-later/after-undo-390.png)

A revised question is back at once, narrow

- Before: upgrades/side-effects/shots/question-later/before-inbox-390.png

![Before: A revised question is back at once, narrow](shots/question-later/before-inbox-390.png)

- After: upgrades/side-effects/shots/question-later/after-revised-390.png

![After: A revised question is back at once, narrow](shots/question-later/after-revised-390.png)

A second question of the same conversation stays, narrow

- Before: upgrades/side-effects/shots/question-later/before-inbox-390.png

![Before: A second question of the same conversation stays, narrow](shots/question-later/before-inbox-390.png)

- After: upgrades/side-effects/shots/question-later/after-second-390.png

![After: A second question of the same conversation stays, narrow](shots/question-later/after-second-390.png)

### 7. Multi-machine posture

The choice reaches the owner’s other machines on the way that carries what was read. If two machines hold different choices of the same moment, the question is shown on both. Until a machine has caught up with the others, it shows every question. A machine with an older version ignores the choice and shows the question as before.

### 8. Rollback cost

Reverting the commit shows all questions again. The choices that were kept are ignored by the older version and harm nothing.

### Conclusion

The owner sees first what can be answered now, and no question is lost. To be looked at after the installation, on the real page of a test agent with invented questions: one is brought back with Undo, and another is put off for a few minutes and must come back by itself at its time.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each choice ends by itself with its time, with Undo or with a change of the question.

### Evidence pointers

tests/e2e/needs-read-alive.test.ts, tests/integration/inbox-reminder.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-needs-pages.test.ts, tests/unit/conversation-read-markers.test.ts. To be looked at after the installation, on the real page of a test agent with invented questions: one is brought back with Undo, and another is put off for a few minutes and must come back by itself at its time.

### Seen before

- **Remind me** puts one question into Later until tomorrow at 9 AM, in the time of the person’s own browser.
- **Later** stands beside “Needs you” with its count. “Change” offers three hours, tomorrow, Monday or a time of one’s own; “Undo” brings the question back at once.
- **It comes back by itself** when the time is reached.
- **A revised question** is a new question: it is shown at once, whatever was chosen for the older text.
- **Another question** of the same conversation stays in the list. Only the one question goes.
- **Only the owner** signed in on the dashboard can do it. The question itself, its deadline and what counts as read do not change, and nobody is told anything.
- **If anything about Later cannot be read or kept,** all questions are shown and the page says so.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named two points; each is answered here.

- **Maturation Path.** The ladder is for behaviour that acts by a judgment of its own and has to earn trust step by step. Here nothing acts by itself: the owner taps, for one question, and only the owner’s own view changes. There is no judgment whose quality could be observed in a practice time, and a switch that nobody turns on would leave the wish unmet. So it is on with the installation, and each failure shows the question.
- **Live-User-Channel Proof Before Done.** Right, and the text was changed for it. The look after the installation now holds the main promise too: on the real page one question is put off for a few minutes and must come back by itself at its time, beside the one that is brought back with Undo.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 27 December 2026, read on e4e5ee9e663c4a7410fe50105a84c70c2c0a57bb (since d499f82a only two lines of one test changed; its code was read whole on b593caf5b3a38c5ec8d1a1eadb362acacfcbbc99, before it was laid on the sealed change S1644)

- Changed after the first readings: a question that was revised counts as a new question and is shown at once; two machines with different choices of the same moment show the question; another question of the same conversation stays in the list.
- **Pictures reviewed (echo-instar-dashboard-makeover):** upgrades/side-effects/shots/question-later/before-inbox-1280.png, upgrades/side-effects/shots/question-later/before-inbox-390.png, after-button-1280.png, after-button-390.png, after-change-1280.png, after-change-390.png, after-undo-1280.png, after-undo-390.png, after-revised-1280.png, after-revised-390.png, after-second-1280.png, after-second-390.png; opened by the reviewer, echo-instar-dashboard-makeover, not the author.
- **Joined:** with the sealed change S1644 one line of dashboard/console/needs-strip.js carries both additions; echo-no-security-stalls read exactly this line on 27 December 2026: PASS. The stand-in server of tests/unit/console-chats-page.test.ts answers the list of questions now with and without a query, as the real server does; without that, seven of its cases were red in the joined run.

Tier 1. Runtime file: dashboard/console/chats.js, dashboard/console/console.css, dashboard/console/needs-strip.js, src/core/ConversationReadMarkers.ts, src/core/ConversationUnreadService.ts, src/data/awareness/needs-you-list.md, src/server/AgentServer.ts, src/server/needsRoutes.ts, src/server/routes.ts. Test file: tests/e2e/needs-read-alive.test.ts, tests/integration/inbox-reminder.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-needs-pages.test.ts, tests/unit/conversation-read-markers.test.ts.

- **Harm removed.** A question the owner cannot answer today stands on top of the Inbox all the same, above the ones that can be answered now. The only ways to make it go were to answer it too early or to look past it each time.
- **Smallest change.** It uses the store that already carries what the owner has read between the machines. One new request to the server; no new file of data, no new setting, no job and no model call.
- **Left out on purpose.** The list outside the Inbox and the phone apps still count questions that were put off. A machine with an older version shows such a question as before.
- **Over-block and under-block.** Over-block and under-block: which questions leave the list.
- **Failure.** Every failure shows the question. A choice that could not be kept is taken back and the page says that it was not saved.
- **Does the server wait?** Nobody waits. A question that is put off comes back by itself.
- **Layer and authority.** Only a dashboard sign-in of the owner may change it. The choice hides a question from the owner’s own Inbox and allows nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The choice reaches the owner’s other machines on the way that carries what was read. If two machines hold different choices of the same moment, the question is shown on both. Until a machine has caught up with the others, it shows every question. A machine with an older version ignores the choice and shows the question as before.
- **External surfaces.** The Inbox of Conversations on the dashboard.
- **Rollback.** Reverting the commit shows all questions again. The choices that were kept are ignored by the older version and harm nothing.
- LIVE: on with the installation

### Seen before

- **Remind me** puts one question into Later until tomorrow at 9 AM, in the time of the person’s own browser.
- **Later** stands beside “Needs you” with its count. “Change” offers three hours, tomorrow, Monday or a time of one’s own; “Undo” brings the question back at once.
- **It comes back by itself** when the time is reached.
- **A revised question** is a new question: it is shown at once, whatever was chosen for the older text.
- **Another question** of the same conversation stays in the list. Only the one question goes.
- **Only the owner** signed in on the dashboard can do it. The question itself, its deadline and what counts as read do not change, and nobody is told anything.
- **If anything about Later cannot be read or kept,** all questions are shown and the page says so.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named two points; each is answered here.

- **Maturation Path.** The ladder is for behaviour that acts by a judgment of its own and has to earn trust step by step. Here nothing acts by itself: the owner taps, for one question, and only the owner’s own view changes. There is no judgment whose quality could be observed in a practice time, and a switch that nobody turns on would leave the wish unmet. So it is on with the installation, and each failure shows the question.
- **Live-User-Channel Proof Before Done.** Right, and the text was changed for it. The look after the installation now holds the main promise too: on the real page one question is put off for a few minutes and must come back by itself at its time, beside the one that is brought back with Undo.

### Framework generality

The Inbox of the dashboard shows the questions that need the owner. Until now each of them stayed on top until it was answered.

## Member: Finished work can be put away in the Inbox and found again

- **Harm:** a finished project keeps its place among the running ones in the Inbox. The owner reads past it each time and cannot say “seen, put it away” without losing it.
- **Smallest change:** it uses the choice store of the change before this one and the record of finished projects that exists. One new request to the server; no new file of data, no new setting, no job and no model call.
- **Left out on purpose:** the phone apps do not have the two sections. A machine with an older version shows the conversation as before. The list holds at most a hundred closings of the last 30 days; older ones stay in the ordinary list.

### Summary of the change

ChiefOfStaffStore.ts remembers which closing ended the present opening of a project; ChiefOfStaffLoop.ts names the closings with a checked result. workProjectsRoutes.ts offers them to the owner and keeps the choice. ConversationReadMarkers.ts carries it to the other machines. chats.js draws Done, Settled, the search and Undo.

### Decision-point inventory

Whether a finished conversation stands under Done or Settled: only by the owner’s choice for exactly this closing and only up to the message seen then.

### 1. Over-block

A conversation in Settled is out of the ordinary list until something new happens in it. The section stands in the Inbox with its count, so it can always be opened.

### 2. Under-block

A project that was closed without a checked result, or longer than 30 days ago, is not offered; its conversation stays in the ordinary list.

### 3. Level-of-abstraction fit

Simplest sound route: in the server’s one read of the projects, from the record of the projects itself and not from a summary.

### Framework generality

The Inbox of the dashboard sorts conversations by what goes on in them. Conversations whose project is finished stood among all the others.

### 4. Signal and authority

Only a dashboard sign-in of the owner may change it. The choice tidies the owner’s own Inbox and allows nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added; the owner chooses.

### 5. Interactions

It stands on the change that puts a question off: same store, other kind of key. An open question or card for a conversation keeps it out of Done.

### 6. External surfaces

The Inbox of Conversations on the dashboard.

### 6b. Operator-surface quality

The Inbox has one task: see what goes on and what needs me. Finished work gets out of the way. “Settle” is a quiet button beside a finished conversation; opening it stays the first thing to do. No number of a record and no name of a setting is on it. Agent proposes, operator approves: only the owner puts something away, no agent can.

### 6c. Delight the user

The desk gets tidy without losing anything. The pictures come from a real browser with invented projects.

1. Clear visual hierarchy: what is running stands above what is done.
2. One obvious next action: open the conversation, or settle it with one tap.
3. Calm spacing and type: both sections appear only when they hold something.
4. No internal ids or raw formatting: names and days only.
5. In a narrow window the button and the search can be reached and nothing runs out of the page.

Done with Settle, wide

- Before: upgrades/side-effects/shots/settled-work/before-inbox-1280.png

![Before: Done with Settle, wide](shots/settled-work/before-inbox-1280.png)

- After: upgrades/side-effects/shots/settled-work/after-done-1280.png

![After: Done with Settle, wide](shots/settled-work/after-done-1280.png)

After Settle, with Undo, wide

- Before: upgrades/side-effects/shots/settled-work/before-inbox-1280.png

![Before: After Settle, with Undo, wide](shots/settled-work/before-inbox-1280.png)

- After: upgrades/side-effects/shots/settled-work/after-settled-1280.png

![After: After Settle, with Undo, wide](shots/settled-work/after-settled-1280.png)

The search in Settled, wide

- Before: upgrades/side-effects/shots/settled-work/before-inbox-1280.png

![Before: The search in Settled, wide](shots/settled-work/before-inbox-1280.png)

- After: upgrades/side-effects/shots/settled-work/after-search-1280.png

![After: The search in Settled, wide](shots/settled-work/after-search-1280.png)

The projects could not be read completely: no Done, no Settled, all conversations stay, wide

- Before: upgrades/side-effects/shots/settled-work/before-inbox-1280.png

![Before: The projects could not be read completely: no Done, no Settled, all conversations stay, wide](shots/settled-work/before-inbox-1280.png)

- After: upgrades/side-effects/shots/settled-work/after-incomplete-1280.png

![After: The projects could not be read completely: no Done, no Settled, all conversations stay, wide](shots/settled-work/after-incomplete-1280.png)

Done with Settle, narrow

- Before: upgrades/side-effects/shots/settled-work/before-inbox-390.png

![Before: Done with Settle, narrow](shots/settled-work/before-inbox-390.png)

- After: upgrades/side-effects/shots/settled-work/after-done-390.png

![After: Done with Settle, narrow](shots/settled-work/after-done-390.png)

After Settle, with Undo, narrow

- Before: upgrades/side-effects/shots/settled-work/before-inbox-390.png

![Before: After Settle, with Undo, narrow](shots/settled-work/before-inbox-390.png)

- After: upgrades/side-effects/shots/settled-work/after-settled-390.png

![After: After Settle, with Undo, narrow](shots/settled-work/after-settled-390.png)

The search in Settled, narrow

- Before: upgrades/side-effects/shots/settled-work/before-inbox-390.png

![Before: The search in Settled, narrow](shots/settled-work/before-inbox-390.png)

- After: upgrades/side-effects/shots/settled-work/after-search-390.png

![After: The search in Settled, narrow](shots/settled-work/after-search-390.png)

The projects could not be read completely: no Done, no Settled, all conversations stay, narrow

- Before: upgrades/side-effects/shots/settled-work/before-inbox-390.png

![Before: The projects could not be read completely: no Done, no Settled, all conversations stay, narrow](shots/settled-work/before-inbox-390.png)

- After: upgrades/side-effects/shots/settled-work/after-incomplete-390.png

![After: The projects could not be read completely: no Done, no Settled, all conversations stay, narrow](shots/settled-work/after-incomplete-390.png)

### 7. Multi-machine posture

The choice reaches the owner’s other machines on the way that carries what was read. If two machines hold different choices of the same moment, the conversation is shown on both. The other machine shows it as soon as the record has reached it. A machine with an older version ignores the choice and shows the conversation as before.

### 8. Rollback cost

Reverting the commit shows all conversations as before. The choices that were kept are ignored by the older version and harm nothing.

### Conclusion

Finished work leaves the desk when the owner says so, and it is found again. To be looked at after the installation, on the real page of a test agent with an invented project: that it is closed with a checked result, settled, found by the search, brought back with Undo, and a new message must bring it back by itself. On two machines of ours, one finished conversation settled on the first is seen settled on the second, then Undo.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A choice ends with Undo, with new activity, or when the project is opened again.

### Evidence pointers

tests/e2e/work-projects-alive.test.ts, tests/integration/inbox-settle.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/work-projects-read.test.ts. To be looked at after the installation, on the real page of a test agent with an invented project: that it is closed with a checked result, settled, found by the search, brought back with Undo, and a new message must bring it back by itself. On two machines of ours, one finished conversation settled on the first is seen settled on the second, then Undo.

### Seen before

- **Done** holds conversations whose project was closed and whose result was checked before the closing. A closed card or the absence of unread messages is not enough.
- **Settle** puts one of them into Settled. **Undo** brings it back, right after the tap or later from Settled.
- **Settled can be searched** by the name of the conversation and its last line. It looks through the loaded conversations, and at most a hundred closings of the last 30 days are among them.
- **New activity wins:** a new or unread message, an open question, an open card or a reopened project brings the conversation back to its ordinary place.
- **Opened and closed again** is a new result: the older choice does not count for it.
- **Only the owner** signed in on the dashboard can do it. The project, its record and what counts as read do not change, and nobody is told anything.
- **If the list of projects cannot be read completely,** Done and Settled do not appear and every loaded conversation stays in the ordinary list. If only the list of conversations is incomplete, the sections show what was loaded, and the page says that something is missing. Newer activity from the missing part moves a conversation back to Recent as soon as it arrives.
- **Only the Inbox changes.** The Work board, Projects, the ordinary list of conversations and the phone apps keep their projects and their counts.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named three points; each is answered here.

- **Judgment Within Floors.** The two limits, a hundred closings and 30 days, bound what one reading of the page carries, because the page reads this list again and again. They take no choice away: an older finished conversation stays in the ordinary list, can be opened, searched and pinned there as before, and nothing about it is lost. The record says it in the first part, so that nobody expects the whole past in Settled.
- **Maturation Path.** The ladder is for behaviour that acts by a judgment of its own and has to earn trust step by step. Here nothing acts by itself: the owner taps, for one conversation, and only the owner’s own view changes. A practice time would show nothing that the tap does not show at once, and every failure leaves the conversation where it was. So it is on with the installation.
- **An Instar Agent Always Serves a Team.** The two sections stand in the owner’s Inbox and are built from the record of the owner’s projects, which other people of the agent do not read today. Offering them there would show them closings they may not see. Their own conversations stay as they are; an Inbox for each person is a change of its own.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 27 December 2026, read on e9040fdff70000256a7f0fa6cef98923a39f5f9c

- Changed after the first reading: only a project that is closed and whose result was checked in the same opening can be put away; a closed card or an unread count is no proof.
- Changed after the second reading: the page’s read keeps the closings instead of folding the whole record each time, and only a reading in the background waits for an open choice; a tap always shows.
- Changed after the third reading: the page asks for the closings with a request header, so every other reader of the project list gets the same answer as before.
- **Pictures reviewed (echo-instar-dashboard-makeover):** upgrades/side-effects/shots/settled-work/before-inbox-1280.png, upgrades/side-effects/shots/settled-work/before-inbox-390.png, upgrades/side-effects/shots/settled-work/after-done-1280.png, upgrades/side-effects/shots/settled-work/after-done-390.png, upgrades/side-effects/shots/settled-work/after-settled-1280.png, upgrades/side-effects/shots/settled-work/after-settled-390.png, upgrades/side-effects/shots/settled-work/after-search-1280.png, upgrades/side-effects/shots/settled-work/after-search-390.png, upgrades/side-effects/shots/settled-work/after-incomplete-1280.png, upgrades/side-effects/shots/settled-work/after-incomplete-390.png; opened by the reviewer, echo-instar-dashboard-makeover, not the author.

Tier 1. Runtime file: dashboard/console/chats.js, src/core/ChiefOfStaffLoop.ts, src/core/ChiefOfStaffStore.ts, src/core/ConversationReadMarkers.ts, src/data/awareness/needs-you-list.md, src/server/routes.ts, src/server/workProjectsRoutes.ts. Test file: tests/e2e/work-projects-alive.test.ts, tests/integration/inbox-settle.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/work-projects-read.test.ts.

- **Harm removed.** A finished project keeps its place among the running ones in the Inbox. The owner reads past it each time and cannot say “seen, put it away” without losing it.
- **Smallest change.** It uses the choice store of the change before this one and the record of finished projects that exists. One new request to the server; no new file of data, no new setting, no job and no model call.
- **Left out on purpose.** The phone apps do not have the two sections. A machine with an older version shows the conversation as before. The list holds at most a hundred closings of the last 30 days; older ones stay in the ordinary list.
- **Over-block and under-block.** Over-block and under-block: which conversations leave the ordinary list.
- **Failure.** Every failure leaves the conversation in its ordinary place. An answer that does not fit the tap is not shown as saved.
- **Does the server wait?** Nobody waits.
- **Layer and authority.** Only a dashboard sign-in of the owner may change it. The choice tidies the owner’s own Inbox and allows nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The choice reaches the owner’s other machines on the way that carries what was read. If two machines hold different choices of the same moment, the conversation is shown on both. The other machine shows it as soon as the record has reached it. A machine with an older version ignores the choice and shows the conversation as before.
- **External surfaces.** The Inbox of Conversations on the dashboard.
- **Rollback.** Reverting the commit shows all conversations as before. The choices that were kept are ignored by the older version and harm nothing.
- LIVE: on with the installation

### Seen before

- **Done** holds conversations whose project was closed and whose result was checked before the closing. A closed card or the absence of unread messages is not enough.
- **Settle** puts one of them into Settled. **Undo** brings it back, right after the tap or later from Settled.
- **Settled can be searched** by the name of the conversation and its last line. It looks through the loaded conversations, and at most a hundred closings of the last 30 days are among them.
- **New activity wins:** a new or unread message, an open question, an open card or a reopened project brings the conversation back to its ordinary place.
- **Opened and closed again** is a new result: the older choice does not count for it.
- **Only the owner** signed in on the dashboard can do it. The project, its record and what counts as read do not change, and nobody is told anything.
- **If the list of projects cannot be read completely,** Done and Settled do not appear and every loaded conversation stays in the ordinary list. If only the list of conversations is incomplete, the sections show what was loaded, and the page says that something is missing. Newer activity from the missing part moves a conversation back to Recent as soon as it arrives.
- **Only the Inbox changes.** The Work board, Projects, the ordinary list of conversations and the phone apps keep their projects and their counts.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named three points; each is answered here.

- **Judgment Within Floors.** The two limits, a hundred closings and 30 days, bound what one reading of the page carries, because the page reads this list again and again. They take no choice away: an older finished conversation stays in the ordinary list, can be opened, searched and pinned there as before, and nothing about it is lost. The record says it in the first part, so that nobody expects the whole past in Settled.
- **Maturation Path.** The ladder is for behaviour that acts by a judgment of its own and has to earn trust step by step. Here nothing acts by itself: the owner taps, for one conversation, and only the owner’s own view changes. A practice time would show nothing that the tap does not show at once, and every failure leaves the conversation where it was. So it is on with the installation.
- **An Instar Agent Always Serves a Team.** The two sections stand in the owner’s Inbox and are built from the record of the owner’s projects, which other people of the agent do not read today. Offering them there would show them closings they may not see. Their own conversations stay as they are; an Inbox for each person is a change of its own.

### Framework generality

The Inbox of the dashboard sorts conversations by what goes on in them. Conversations whose project is finished stood among all the others.
