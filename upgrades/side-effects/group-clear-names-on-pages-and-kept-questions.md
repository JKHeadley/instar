# Side-Effects Review — Group: names instead of ids and an answer that keeps its question

**Version / slug:** `group-clear-names-on-pages-and-kept-questions`

**Change class:** correction — corrects: observed: in December 2026 several dashboard pages showed internal ids and setting keys where a person expects a name; on 26 December 2026, many short answers from the last months could not be matched to the message they answered, because the log and the history had dropped its number — surface: labels on the pages of the dashboard and a reply in the message log, the history and the conversation search

1. **Harm, one per member:** (1) Several pages showed internal ids and setting keys in ordinary labels. A person cannot tell from them which computer, conversation or safety check is meant. (2) When a person answers a message with a short "yes", the log and the history kept the "yes" but not which message it answers, although Telegram says so. Nobody could check later what was agreed to.
2. **Smallest change:** (1) Each of these labels goes through the helper that already decides what is a name, and a counter that nothing ever raised is removed. LIVE: on with the installation. (2) The number Telegram already sends is kept: one optional field in the log row and one optional column in the history; the search shows it. LIVE: on with the installation.
3. **Left out:** (1) The ids inside links, in the technical details and in the look-up by id, and the pages Schedule, Plans and Projects of the console. (2) No guess for old messages, no number for answers from the app, and no rule that reads the number to permit anything.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Labels show names or plain words where they showed ids | group-clear-names-on-pages-and-kept-questions.md | upgrades/side-effects/clear-names-on-pages-and-kept-questions.eli16.md |
| A short yes can be matched to its question later | group-clear-names-on-pages-and-kept-questions.md | upgrades/side-effects/clear-names-on-pages-and-kept-questions.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one puts names where the pages showed internal ids and one keeps which message a reply answers, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the labels a revert does. For the answered message a revert does.

## Side-effects questions

1. **Over-block:** A real name that looks like an id, for example one made only of digits, is not shown. A reply to the very message that opened a topic is stored without a number, because Telegram marks every plain message there in the same way.
2. **Under-block:** Two machines without a name look alike in a label; the exact id is one tap away where a decision depends on it. Older messages, answers typed without the reply function and answers from the app have no number; they read as not known.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Nobody sees more than before; no request and no field is added. The number of an answered message permits nothing; no gate or approval reads it. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Home and Settings now show the same title for the same safety check. A computer with an older version keeps the message in its copy but not the number; the computer that received the message keeps both.
6. **External surfaces:** Labels on Home, Inside, Development, Repositories, Notifications, the maturation board and the older dashboard change; The conversation search has one more optional field in a Telegram result.
7. **Multi-machine posture:** A machine without a known name is called a linked machine, or the page says that its name is unavailable. The copy for another computer carries the number as an optional field.
8. **Rollback cost:** revert the commit, or one member's files. The ids stand in the labels again; nothing stored has changed. The history keeps one column that nothing reads any more.

## Framework generality

The labels are the same on claude-code, codex-cli, gemini-cli and any other framework. The message records are written by the server before any agent framework is involved.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The labels: joined with main, all 480 cases of the 27 named files pass, none skipped. Without the change exactly the ten planned cases fail.
- The answered message: joined with main, all 2783 cases of the 210 named files pass. Without the change exactly the 14 planned cases fail.

## 6b. Operator-surface quality

Labels show names or plain words. Agent proposes, operator approves: an approval sends the same values as before, only the text beside it is shorter. For the answered message no page changes.

## 6c. Delight the user

The pages speak in names and sentences, not in strings of letters and numbers. A short yes keeps its question.

The pictures come from a real browser with invented content.

Home on a phone:

Before: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-home-390.png
After: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-home-390.png

Home on a computer:

Before: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-home-1280.png
After: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-home-1280.png

Notifications on a phone:

Before: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-notices-390.png
After: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-notices-390.png

Notifications on a computer:

Before: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-notices-1280.png
After: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-notices-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The labels start nothing. Keeping the number starts nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** Two helpers for names existed already; some pages did not use them. Telegram already sent the number and the session already got it; only the two records dropped it.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the labels; one run for the answered message), every run completed; every point is answered in the member's record: three possible points for the labels, all answered in the record, one possible point for the answered message, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-home-390.png, upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-home-390.png, upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-home-1280.png, upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-home-1280.png, upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-notices-390.png, upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-notices-390.png, upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-notices-1280.png, upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-notices-1280.png. Home before: a long machine id stands as the name of a session, and two safety checks show the names of their settings. After: the session is called "A session", and the checks read "Burn detection" and "Prompt gate". Notifications before: "1 occurrence" stands beside the date of a single notice; after: only the date, and a notice that came four times still says so. Nothing is cut off or overlaps at either width.

## Member: The pages speak in names, not in internal ids

- **Harm:** several pages showed internal ids and setting keys in ordinary labels. A person cannot tell from them which computer, conversation or safety check is meant.
- **Smallest change:** each of these labels goes through the helper that already decides what is a name. A counter that nothing ever raised is removed.
- **Left out on purpose:** the ids inside links, in the technical details and in the look-up by id, and the pages Schedule, Plans and Projects of the console.

### Summary of the change

Labels in home-model, development-model, repos-model and maturation-board go through verifiedDisplayName and plainReferenceText. Safety checks on Home use the titles of the Settings page. The counter for threads past their time is removed from inside-model, with its note.

### Decision-point inventory

None is added. The existing helper decides whether a text is a name.

### 1. Over-block

A real name that looks like an id is not shown, for example one made only of digits. This rule is the one the other pages use today.

### 2. Under-block

A new kind of id that the helper does not know would still be shown. It would then be shown on every page and is mended in one place.

### 3. Level-of-abstraction fit

Simplest sound route: the pages that write the labels, with the helper they share.

### Framework generality

the same on all frameworks. Only the dashboard changes.

### 4. Signal and authority

None. Nobody sees more than before, neither owner nor member nor guest: no request and no field is added. An approval still sends the same values; only the text beside it is shorter. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. Every step is decided by code.

### 5. Interactions

Home and Settings now show the same title for the same safety check.

### 6. External surfaces

Labels on the pages named above. No route, message or stored record changes.

### 6b. Operator-surface quality

Labels show names or plain words. Where no name is known, the page says so in words and does not print the internal id. An id that a person needs to check before a decision about a machine is one tap away. Nothing is added to the pages.

### 6c. Delight the user

Somebody who opens the dashboard reads names and sentences, not strings of letters and numbers.

1. Clear visual hierarchy: unchanged; the main line of a row is now always words.
2. One obvious next action: unchanged on every page.
3. Calm spacing and type: rows lose a second line that held only a key.
4. No internal ids or raw formatting: this is what the change is about.
5. Polish matched across surfaces: the same helper decides what is a name on every page, and the older dashboard follows it.

The pictures show both versions with made-up data in Chrome on 27 December 2026. They do not show a live dashboard or a physical phone.

Home. Phone

- Before: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-home-390.png

![Before: Home. Phone](shots/pages-speak-in-names-not-in-ids/before-home-390.png)

- After: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-home-390.png

![After: Home. Phone](shots/pages-speak-in-names-not-in-ids/after-home-390.png)

Home. Computer

- Before: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-home-1280.png

![Before: Home. Computer](shots/pages-speak-in-names-not-in-ids/before-home-1280.png)

- After: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-home-1280.png

![After: Home. Computer](shots/pages-speak-in-names-not-in-ids/after-home-1280.png)

Notifications. Phone

- Before: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-notices-390.png

![Before: Notifications. Phone](shots/pages-speak-in-names-not-in-ids/before-notices-390.png)

- After: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-notices-390.png

![After: Notifications. Phone](shots/pages-speak-in-names-not-in-ids/after-notices-390.png)

Notifications. Computer

- Before: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-notices-1280.png

![Before: Notifications. Computer](shots/pages-speak-in-names-not-in-ids/before-notices-1280.png)

- After: upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-notices-1280.png

![After: Notifications. Computer](shots/pages-speak-in-names-not-in-ids/after-notices-1280.png)

### 7. Multi-machine posture

Each page shows what every machine answers, as before. A machine without a known name is called a linked machine or says that its name is unavailable.

### 8. Rollback cost

Revert the commit and install. Nothing stored has changed.

### Conclusion

Where a person reads, there are words. Where a program compares, the ids stay. Nothing was measured for this record.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

### Evidence pointers

tests/unit/console-development.test.ts, console-home-model.test.ts, console-home-one-answer.test.ts, console-inside.test.ts, console-maturation-board.test.ts and console-notifications.test.ts. Nothing was measured for this record.

### Seen before

- **Searched:** every page of the console and the older dashboard for labels that print an id or a key, and the helpers that turn ids into names.
- **Found:** two helpers exist already, one that tells a name from an id and one that puts ids in running text into words. Some pages did not use them.
- **Differs:** no new helper is written, only the missing calls are added.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. The first two did not change the code; the third added a sentence to this record.

- **Does the look of a text prove that it is a name?** No, and nothing is decided by it. The helper only chooses what a label says. Every action still sends the id that the server gave, and where a person has to compare it, the id is one tap away. The helper exists and other pages use it already; this change makes the remaining pages follow the same rule. A name made only of digits is not shown today either.
- **Is it proven on a live dashboard?** Not yet, and this record does not claim it. The cases and the pictures use made-up data, because pictures of a real dashboard would show private things. The pages are looked at on a real installation after the update.
- **Who may see the names?** Nobody sees more than before. The change adds no request and no field: each page uses only what the server already sent to the same person. An owner, a member or a guest gets the answer that the server allows them, and the page now prints less of it, not more.

### Second-pass review

**Reviewer:** No Security Stalls. They did not build the change.

**Verdict:** PASS on the code, on 27 December 2026, after three corrections.

1. Labels go through the helper that other pages use already. No new rule decides what a name is.
2. Ids stay where a program needs them: in links, in what an approval sends and in the look-up of a report by its number.
3. The reader asked for three corrections: safety checks on Home carry readable titles like those in Settings, the source id for the look-up of a piece of evidence stays one tap away, and the maturation board names the setting in its technical details again. All three are in.
4. The counter that is removed was never raised by any program, so it always showed zero.

**Pictures reviewed (No Security Stalls, 27 December 2026):** upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-home-390.png, upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-home-390.png, upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-home-1280.png, upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-home-1280.png, upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-notices-390.png, upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-notices-390.png, upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/before-notices-1280.png and upgrades/side-effects/shots/pages-speak-in-names-not-in-ids/after-notices-1280.png. All eight were opened by the reviewer. The long ids and the three setting names are gone, every name still differs from the others, the notice that came once shows no count, the other still says 4 occurrences, and nothing moved or is cut off.

Tier 1. Runtime file: dashboard/console/home-model.js, development-model.js, development.js, inside-model.js, inside.js, maturation-board.js, notifications.js, repos-model.js and dashboard/index.html. Test file: tests/unit/console-development.test.ts, console-home-model.test.ts, console-home-one-answer.test.ts, console-inside.test.ts, console-maturation-board.test.ts and console-notifications.test.ts.

- **Harm removed.** Several pages showed internal ids and setting keys in ordinary labels. A person cannot tell from them which computer, conversation or safety check is meant.
- **Smallest change.** Each of these labels goes through the helper that already decides what is a name. A counter that nothing ever raised is removed.
- **Left out on purpose.** The ids inside links, in the technical details and in the look-up by id, and the pages Schedule, Plans and Projects of the console.
- **Over-block and under-block.** Two machines without a name look alike in a label. The exact id is one tap away where a decision depends on it.
- **Failure.** If a name cannot be read, the page shows plain words in its place and stays usable.
- **Does the server wait?** No. No request is added.
- **Layer and authority.** None. Nobody sees more than before, neither owner nor member nor guest: no request and no field is added. An approval still sends the same values; only the text beside it is shorter. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each page shows what every machine answers, as before. A machine without a known name is called a linked machine or says that its name is unavailable.
- **External surfaces.** Labels on the pages named above. No route, message or stored record changes.
- **Rollback.** Revert the commit and install. Nothing stored has changed.
- LIVE: on with the installation

### Seen before

- **Searched:** every page of the console and the older dashboard for labels that print an id or a key, and the helpers that turn ids into names.
- **Found:** two helpers exist already, one that tells a name from an id and one that puts ids in running text into words. Some pages did not use them.
- **Differs:** no new helper is written, only the missing calls are added.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. The first two did not change the code; the third added a sentence to this record.

- **Does the look of a text prove that it is a name?** No, and nothing is decided by it. The helper only chooses what a label says. Every action still sends the id that the server gave, and where a person has to compare it, the id is one tap away. The helper exists and other pages use it already; this change makes the remaining pages follow the same rule. A name made only of digits is not shown today either.
- **Is it proven on a live dashboard?** Not yet, and this record does not claim it. The cases and the pictures use made-up data, because pictures of a real dashboard would show private things. The pages are looked at on a real installation after the update.
- **Who may see the names?** Nobody sees more than before. The change adds no request and no field: each page uses only what the server already sent to the same person. An owner, a member or a guest gets the answer that the server allows them, and the page now prints less of it, not more.

### Framework generality

the same on all frameworks. Only the dashboard changes.

## Member: The number of the answered message is kept

- **Harm:** When a person answers a message with a short "yes", the log and the history keep the "yes" but not which message it answers, although Telegram says so. In a review on 26 December 2026, many short answers from the last months could not be matched to their question any more. So nobody can check later what was agreed to.
- **Smallest change:** The number Telegram already sends is kept: one optional field in the log row and one optional column in the history. The search shows it, and the copy on another computer keeps it.
- **Left out on purpose:** No guess for old messages; they stay without a number. No rule reads the number to permit anything. The app is not touched, because it sends no such number yet. Messages the agent itself sends are not changed.

### Summary of the change

The five places that log a message from Telegram, and the route that takes one over from the lifeline, pass on the number of the answered message. The log row, the history row, the copy for another computer and the search result each have one optional field for it.

### Decision-point inventory

One: is it a real answer? A whole number above zero that is not the message which opened the topic: keep it. Anything else: keep the message without a number.

### 1. Over-block

Nothing is blocked. A reply to the very message that opened a topic is stored without a number, because Telegram marks every plain message there in the same way and the two cannot be told apart.

### 2. Under-block

Messages from before the installation, answers typed without the reply function, and answers from the app have no number. They read as "not known".

### 3. Level-of-abstraction fit

Simplest sound route: the value goes the way the message already goes. One small function decides for both ways in.

### Framework generality

The records are written by the server before any agent framework is involved; the change is the same for all of them.

### 4. Signal and authority

The number is a hint for reading. No gate, approval or operator check looks at it, and the guide for agents says so. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment and no model call. The number is read, not guessed.

### 5. Interactions

A number that is missing, not whole, or not above zero is left out and the message is stored as before. No message can be lost because of it. The history table gets one empty column at the first start. The step looks whether the column is there, so it can run twice. An older program names its own columns, so it goes on writing; it sets the version back, and the step then runs again without effect.

### 6. External surfaces

The conversation search has one more optional field in a Telegram result. Nothing is sent to Telegram, and no message text changes.

### 6b. Operator-surface quality

No page or form is touched.

### 7. Multi-machine posture

The copy between computers carries the number as an optional field. A computer with an older version ignores it and keeps the message; its own copy then has no number. A broken value is dropped, the message is kept.

### 8. Rollback cost

Revert the commit. The column may stay; an older program does not look at it. LIVE: on with the installation.

### Conclusion

A short answer can be read together with its question. The unit file covers both log writers, the history over a restart, reading the log again, sorting in recovered messages, a second migration with an older program still writing, the copy for another computer and a search hit from one. The end-to-end file sends a reply through the real lifeline and the real server and finds the number in the log, the history and the search.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

### Evidence pointers

tests/unit/answered-message-number.test.ts, tests/e2e/answered-message-alive.test.ts, tests/unit/topic-row-writer.test.ts. The unit file covers both log writers, the history over a restart, reading the log again, sorting in recovered messages, a second migration with an older program still writing, the copy for another computer and a search hit from one. The end-to-end file sends a reply through the real lifeline and the real server and finds the number in the log, the history and the search.

### Seen before

- **Searched:** the log row, the history table, the hand-over from the lifeline, the copy between computers and the search, and the merged changes since February.
- **Found:** the lifeline already sends the number and the message handed to the session already carries it. Only the two records and what reads them dropped it.
- **Changed:** the existing writers and the existing migration step. No second record and no new route.

### Constitution check

One completed run, one possible point, answered here; the code stays.

- **Nothing that mattered is silently lost (an older computer drops the number while copying a reply):** true only while a computer still runs an older version. The computer that received the message keeps the number in its log and its history, so it is not lost, only missing in one copy, exactly as it is missing everywhere today. A missing number reads as "not known", never as "no answer", and the guide for agents says so. The computers are updated within days of each other; a detector and a repair for that gap would be larger than the change itself.

### Second-pass review

**Reviewer:** Ladder Operations

Read by a session that did not write it (Ladder Operations), on the code of head 16566e87, the same changed lines as 030a253b on the later base: PASS. The number is taken right on both ways in: the lifeline sends the conversation's name only for the message that created it, and the thread number is the second net. The column is added after a look at the real columns, so running it twice does no harm, and an older program goes on writing its own columns. Approvals read their own receipts, never this number.

Tier 1. Runtime files: src/commands/server.ts, src/memory/TopicMemory.ts, src/memory/topicRowCarrier.ts, src/memory/topicRowWriter.ts, src/messaging/TelegramAdapter.ts, src/messaging/shared/MessageLogger.ts, src/scaffold/conversationSearchGuidance.ts, src/server/mobileConversationSearchRoutes.ts, src/server/routes.ts. Test files: tests/unit/answered-message-number.test.ts, tests/e2e/answered-message-alive.test.ts, tests/unit/topic-row-writer.test.ts.

- **Harm removed.** When a person answers a message with a short "yes", the log and the history keep the "yes" but not which message it answers, although Telegram says so. In a review on 26 December 2026, many short answers from the last months could not be matched to their question any more. So nobody can check later what was agreed to.
- **Smallest change.** The number Telegram already sends is kept: one optional field in the log row and one optional column in the history. The search shows it, and the copy on another computer keeps it.
- **Left out on purpose.** No guess for old messages; they stay without a number. No rule reads the number to permit anything. The app is not touched, because it sends no such number yet. Messages the agent itself sends are not changed.
- **Over-block.** Nothing is blocked. A reply to the very message that opened a topic is stored without a number, because Telegram marks every plain message there in the same way and the two cannot be told apart.
- **Under-block.** Messages from before the installation, answers typed without the reply function, and answers from the app have no number. They read as "not known".
- **Failure.** A number that is missing, not whole, or not above zero is left out and the message is stored as before. No message can be lost because of it.
- **Data step.** The history table gets one empty column at the first start. The step looks whether the column is there, so it can run twice. An older program names its own columns, so it goes on writing; it sets the version back, and the step then runs again without effect.
- **Does the server wait?** Only for the one column at the first start; adding an empty column does not rewrite the table.
- **Layer and authority.** The number is a hint for reading. No gate, approval or operator check looks at it, and the guide for agents says so. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The copy between computers carries the number as an optional field. A computer with an older version ignores it and keeps the message; its own copy then has no number. A broken value is dropped, the message is kept.
- **External surfaces.** The conversation search has one more optional field in a Telegram result. Nothing is sent to Telegram, and no message text changes.
- **Rollback.** Revert the commit. The column may stay.

### Seen before

- **Searched:** the log row, the history table, the hand-over from the lifeline, the copy between computers and the search, and the merged changes since February.
- **Found:** the lifeline already sends the number and the message handed to the session already carries it. Only the two records and what reads them dropped it.
- **Changed:** the existing writers and the existing migration step. No second record and no new route.

### Constitution check

One completed run, one possible point, answered here; the code stays.

- **Nothing that mattered is silently lost (an older computer drops the number while copying a reply):** true only while a computer still runs an older version. The computer that received the message keeps the number in its log and its history, so it is not lost, only missing in one copy, exactly as it is missing everywhere today. A missing number reads as "not known", never as "no answer", and the guide for agents says so. The computers are updated within days of each other; a detector and a repair for that gap would be larger than the change itself.

### Framework generality

The records are written by the server before any agent framework is involved; the change is the same for all of them.
