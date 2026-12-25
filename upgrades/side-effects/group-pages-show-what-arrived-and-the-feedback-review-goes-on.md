# Side-Effects Review — Group: pages show what arrived, a message takes only its own files, and the feedback review goes on

**Version / slug:** `group-pages-show-what-arrived-and-the-feedback-review-goes-on`

**Change class:** correction — corrects: observed: on 25 December 2026, in a trial with made-up documents, a decision that had arrived was not shown because the other list failed; on 25 December 2026, in a trial with dummy files, a file added after Send went out with the message before it; on 25 December 2026, in a trial with made-up answers, a notice that had arrived was not shown because the push choices could not be read; on 25 December 2026 eight feedback review runs in a row failed because every account was over 75 percent of its week, and the retries between them counted as success — surface: the page Documents and the text box of an open session on the page Sessions and the page Notifications and the review of feedback reports

1. **Harm, one per member:** (1) The page Documents reads two lists: all documents, and the ones that wait for a decision. If the first failed, a decision that had arrived was not shown. If the second failed, the page looked as if nothing waited. Found by a trial on 25 December 2026; nobody has reported it. (2) On the page Sessions, Send first uploads the files and then sends the message. What a person does in that time went wrong. A file added after Send went out with the first message. Ctrl or Cmd and Enter could send the same message twice. If the first of two files was removed, it was sent all the same and the second one was lost. Text typed meanwhile was lost. Found by trials on 25 December 2026; nobody has reported it. (3) The page Notifications reads the push choices and the notices. If one of the two failed, the other one was hidden too, although it had arrived. Found by a trial on 25 December 2026; nobody has reported it. (4) The review of feedback reports stood still because no subscription account it may use was under 75 percent of its week: eight failed runs in a row on 25 December 2026, and at least three on 23 December, when one account was chosen by name. The retry after a failure found nothing due and counted as a success, so the fault looked healed each time.
2. **Smallest change:** (1) The two lists are read apart. What one of them brought is shown, and what could not be read is said. (2) Send takes its own files out of the tray, and a later file waits for the next message. Until the upload is over the text box is read-only and Send does nothing. If an upload fails, text and files come back in the old order. (3) Each read keeps its own result. What arrived is shown, and in the place of the other half stands what could not be read and why. (4) The limit is 95 percent, held in one constant that the choice of an account, the booking of a call and the sorting step share. A run that finds nothing due only because a refusal put the reports back is reported as failed.
3. **Left out:** (1) who may see or decide, the page when documents are switched off or you are signed out, and the page when both lists arrive. (2) the upload request, the protocol, how a message is confirmed or kept as a draft, the size limit, and attaching only on this machine. (3) marking a notice read, saving a choice, the PIN, who sees what, and the page when both arrive, when notifications are switched off, or when you are signed out. (4) a setting for the number, the retry rules of the scheduler, which goes on trying at most six times, the same limit in the ecosystem ideas service, two specs that still say 75, and one guide sentence in older instruction files, which decides nothing.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The two lists are read apart, and each one that was not read is named | group-pages-show-what-arrived-and-the-feedback-review-goes-on.md | upgrades/side-effects/pages-show-what-arrived-and-the-feedback-review-goes-on.eli16.md |
| Send takes its files as a batch, the text box waits, and a failure gives everything back | group-pages-show-what-arrived-and-the-feedback-review-goes-on.md | upgrades/side-effects/pages-show-what-arrived-and-the-feedback-review-goes-on.eli16.md |
| Each read keeps its own result, and a failed one is named with its reason | group-pages-show-what-arrived-and-the-feedback-review-goes-on.md | upgrades/side-effects/pages-show-what-arrived-and-the-feedback-review-goes-on.eli16.md |
| One shared limit, and a run held up by a refusal is reported as failed | group-pages-show-what-arrived-and-the-feedback-review-goes-on.md | upgrades/side-effects/pages-show-what-arrived-and-the-feedback-review-goes-on.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** While files upload, nothing can be typed, and a file can no longer be taken out after Send. An account may now be used by the feedback review up to 95 percent of its week.
2. **Under-block:** 
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. 
6. **External surfaces:** two new sentences on the page Documents, only when a list could not be read; the text box of a session is read-only while its files upload; two new sentences on the page Notifications, only when a read failed; the feedback review uses an account up to 95 percent instead of 75.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No data migration. The guide for the agents is written anew by every update; one sentence in older instruction files keeps the old number.

## Framework generality

The three pages do not depend on the program that runs in a session (claude-code, codex-cli or gemini-cli). The feedback review uses codex-cli accounts only, as before; the new limit changes nothing about that.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The page Documents: without the repair 12 of 17 cases of the test file pass and exactly the five planned ones fail; with it all 329 cases of the 5 named files pass (303 unit, 5 integration, 21 end to end), none skipped.
- The text box of a session: without the repair 2 of 10 cases of the test file pass and exactly the eight planned ones fail; with it all 224 cases of the 9 named files pass (186 unit, 13 integration, 25 end to end), none skipped.
- The page Notifications: without the repair 4 of 12 cases of the test file pass and exactly the eight planned ones fail; with it all 162 cases of the 5 named files pass (136 unit, 5 integration, 21 end to end), none skipped.
- The feedback review: without the repair exactly twelve cases fail, eight unit and four integration; three of the four fail only because the first one, which gives the approval, stops early. With it all 1830 cases of the 103 named files pass (1725 unit, 80 integration, 25 end to end), none skipped.

## 6b. Operator-surface quality

Four new sentences on two pages, only when a read failed. The text box of a session is locked while its files upload. No new button.

## 6c. Delight the user

What arrived is shown, and what could not be read is said. The pictures show the three pages with made-up data at 390 and 1280 pixels width.

Before: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/before-list-fails-390.png
After: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/after-list-fails-390.png
Before: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/before-list-fails-1280.png
After: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/after-list-fails-1280.png
Before: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/before-decisions-fail-390.png
After: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/after-decisions-fail-390.png
Before: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/before-decisions-fail-1280.png
After: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/after-decisions-fail-1280.png
Before: upgrades/side-effects/shots/a-later-file-stays-for-the-next-message/before-390.png
After: upgrades/side-effects/shots/a-later-file-stays-for-the-next-message/after-390.png
Before: upgrades/side-effects/shots/a-later-file-stays-for-the-next-message/before-1280.png
After: upgrades/side-effects/shots/a-later-file-stays-for-the-next-message/after-1280.png
Before: upgrades/side-effects/shots/the-half-that-arrived-stays/before-choices-fail-390.png
After: upgrades/side-effects/shots/the-half-that-arrived-stays/after-choices-fail-390.png
Before: upgrades/side-effects/shots/the-half-that-arrived-stays/before-choices-fail-1280.png
After: upgrades/side-effects/shots/the-half-that-arrived-stays/after-choices-fail-1280.png
Before: upgrades/side-effects/shots/the-half-that-arrived-stays/before-notices-fail-390.png
After: upgrades/side-effects/shots/the-half-that-arrived-stays/after-notices-fail-390.png
Before: upgrades/side-effects/shots/the-half-that-arrived-stays/before-notices-fail-1280.png
After: upgrades/side-effects/shots/the-half-that-arrived-stays/after-notices-fail-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A feedback review that was refused comes back after the same fifteen minutes as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all four runs completed; every point is answered in the member's record: one for the page Documents, two for the text box of a session, one for the page Notifications, four for the feedback review.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes):** each pair at 390 and at 1280 pixels. upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/before-list-fails-390.png, upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/before-list-fails-1280.png show only the failure, upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/after-list-fails-390.png, upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/after-list-fails-1280.png show the waiting decision above it; upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/before-decisions-fail-390.png, upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/before-decisions-fail-1280.png look as if nothing waited, upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/after-decisions-fail-390.png, upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/after-decisions-fail-1280.png say that this could not be checked; upgrades/side-effects/shots/a-later-file-stays-for-the-next-message/before-390.png, upgrades/side-effects/shots/a-later-file-stays-for-the-next-message/before-1280.png show an empty tray after the second file went along, upgrades/side-effects/shots/a-later-file-stays-for-the-next-message/after-390.png, upgrades/side-effects/shots/a-later-file-stays-for-the-next-message/after-1280.png show that file still waiting; upgrades/side-effects/shots/the-half-that-arrived-stays/before-choices-fail-390.png, upgrades/side-effects/shots/the-half-that-arrived-stays/before-choices-fail-1280.png, upgrades/side-effects/shots/the-half-that-arrived-stays/before-notices-fail-390.png, upgrades/side-effects/shots/the-half-that-arrived-stays/before-notices-fail-1280.png show one sentence and nothing else, upgrades/side-effects/shots/the-half-that-arrived-stays/after-choices-fail-390.png, upgrades/side-effects/shots/the-half-that-arrived-stays/after-choices-fail-1280.png show the notice, and upgrades/side-effects/shots/the-half-that-arrived-stays/after-notices-fail-390.png, upgrades/side-effects/shots/the-half-that-arrived-stays/after-notices-fail-1280.png show the push choices. The reasons for a failure in the pictures are made up.

## Member: The Documents page shows a waiting decision even when the list fails

- **Harm:** the page reads two lists: all documents, and the ones that wait for your decision. If the first failed, a decision that had arrived was not shown. If the second failed, the page looked as if nothing waited. Found by a trial on 25 December 2026. Nobody has reported it.
- **Smallest change:** the two lists are read apart. What one of them brought is shown, and what could not be read is said.
- **Left out on purpose:** who may see or decide, the page when documents are switched off or you are signed out, and the page when both lists arrive.

### Summary of the change

renderDocuments in documents.js looks at the two answers apart, shows the decisions that arrived first and names each list that was not read. Tier 1, the lightest of the review levels: one page, undone by a revert.

### Decision-point inventory

None. The page shows what the server answered; it decides nothing about a document.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

An older server without the question about decisions cannot be told from somebody who may not decide; the page says nothing there, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that draws the page.

### Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The home page reads the waiting decisions itself and does not change.

### 6. External surfaces

The page Documents in the dashboard. No route, request format or stored data changes. Who may see or decide does not change.

### 6b. Operator-surface quality

No control is moved or added. The decision stays at the top and opens its own page. The page gives the server's answer as the reason, as other pages do. At 390 pixels nothing runs off the side.

### 6c. Delight the user

What needs you is shown even on a bad day.

1. Clear visual hierarchy: the decision first, then what could not be read.
2. One obvious next action: open the document that waits.
3. Calm spacing and type: the shared card and the shared note.
4. No internal ids or raw formatting: plain words and the reason.
5. Polish matched across surfaces: one page serves phone and computer.

The pictures show the page of both versions with made-up documents, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

The documents fail, a decision waits. Phone

- Before: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/before-list-fails-390.png

![Before: The documents fail, a decision waits. Phone](shots/a-decision-is-not-hidden-by-a-failed-list/before-list-fails-390.png)

- After: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/after-list-fails-390.png

![After: The documents fail, a decision waits. Phone](shots/a-decision-is-not-hidden-by-a-failed-list/after-list-fails-390.png)

The documents fail, a decision waits. Computer

- Before: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/before-list-fails-1280.png

![Before: The documents fail, a decision waits. Computer](shots/a-decision-is-not-hidden-by-a-failed-list/before-list-fails-1280.png)

- After: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/after-list-fails-1280.png

![After: The documents fail, a decision waits. Computer](shots/a-decision-is-not-hidden-by-a-failed-list/after-list-fails-1280.png)

The decisions fail. Phone

- Before: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/before-decisions-fail-390.png

![Before: The decisions fail. Phone](shots/a-decision-is-not-hidden-by-a-failed-list/before-decisions-fail-390.png)

- After: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/after-decisions-fail-390.png

![After: The decisions fail. Phone](shots/a-decision-is-not-hidden-by-a-failed-list/after-decisions-fail-390.png)

The decisions fail. Computer

- Before: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/before-decisions-fail-1280.png

![Before: The decisions fail. Computer](shots/a-decision-is-not-hidden-by-a-failed-list/before-decisions-fail-1280.png)

- After: upgrades/side-effects/shots/a-decision-is-not-hidden-by-a-failed-list/after-decisions-fail-1280.png

![After: The decisions fail. Computer](shots/a-decision-is-not-hidden-by-a-failed-list/after-decisions-fail-1280.png)

### 7. Multi-machine posture

No state. Both lists are read each time the page opens, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A failed list no longer hides a decision, and no longer looks like an empty one. The shipped page of both versions in Chrome on 25 December 2026, made-up documents, nine situations. The documents fail, a decision waits: before only "Can't tell"; after the decision and the reason. The decisions fail: before no sign of it; after one line. Both fail: before one reason; after both. Switched off only on the second read: before "Can't tell"; after the page for switched off. Both arrive, both are empty, switched off, and somebody who may not decide: the same in both versions.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/console-documents.test.ts. The shipped page of both versions in Chrome on 25 December 2026, made-up documents, nine situations. The documents fail, a decision waits: before only "Can't tell"; after the decision and the reason. The decisions fail: before no sign of it; after one line. Both fail: before one reason; after both. Switched off only on the second read: before "Can't tell"; after the page for switched off. Both arrive, both are empty, switched off, and somebody who may not decide: the same in both versions.

### Seen before

- **Searched:** the page, the server's answers for both lists, the tests, open pull requests and waiting changes.
- **Found:** the page stopped at the first failed list, and took a failed second list for an empty one.
- **Differs:** it uses the shared card "Can't tell" and the shared look for notes. No new control.

### Constitution check

One completed run, 112 standards, one possible point, right and answered here; the code stays.

- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page of both versions with made-up documents in nine situations. The page as installed was not part of that. A look at the page on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of cfd4f98a on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. A decision that arrived is shown when the documents fail.
2. The two final answers, switched off and signed out, are known in both forms, for each of the two lists. The second form comes from the console's repeated read. Project Momentum found that it was missing; the first version was withdrawn before any PASS.
3. A 404 on the decisions stays an answer to somebody who may not decide.
4. Who may see or decide is untouched.

**Pictures reviewed (Ladder Operations):** before-list-fails-390.png, after-list-fails-390.png, before-list-fails-1280.png, after-list-fails-1280.png, before-decisions-fail-390.png, after-decisions-fail-390.png, before-decisions-fail-1280.png and after-decisions-fail-1280.png. All eight were opened by the reviewer on the first version. They were taken again for this version, and the sheet of all eight is byte for byte the same.

Tier 1. Runtime file: dashboard/console/documents.js. Test file: tests/unit/console-documents.test.ts.

- **Harm removed.** The page reads two lists: all documents, and the ones that wait for your decision. If the first failed, a decision that had arrived was not shown. If the second failed, the page looked as if nothing waited. Found by a trial on 25 December 2026. Nobody has reported it.
- **Smallest change.** The two lists are read apart. What one of them brought is shown, and what could not be read is said.
- **Left out on purpose.** Who may see or decide, the page when documents are switched off or you are signed out, and the page when both lists arrive.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: an older server that does not know the question about decisions gives the same answer as for somebody who may not decide. There the page says nothing, as before.
- **Failure.** Each list that cannot be read is named with its reason. An answer without a list counts as not read.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. Both lists are read each time the page opens, as before.
- **External surfaces.** The page Documents in the dashboard. No route, request format or stored data changes. Who may see or decide does not change.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the page, the server's answers for both lists, the tests, open pull requests and waiting changes.
- **Found:** the page stopped at the first failed list, and took a failed second list for an empty one.
- **Differs:** it uses the shared card "Can't tell" and the shared look for notes. No new control.

### Constitution check

One completed run, 112 standards, one possible point, right and answered here; the code stays.

- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page of both versions with made-up documents in nine situations. The page as installed was not part of that. A look at the page on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

## Member: A message to a session takes only its own files along and is sent once

- **Harm:** Send first uploads the files and then sends the message. What you do in that time went wrong. A file added after Send went out with the first message. Ctrl or Cmd and Enter could send the same message twice. If the first of two files was removed, it was sent all the same and the second one was lost. Text typed meanwhile was lost. Found by trials on 25 December 2026. Nobody has reported it.
- **Smallest change:** Send takes its own files out of the tray; a later file waits for the next message. Until the upload is over the text box is read-only and Send does nothing. If an upload fails, text and files come back in the old order.
- **Left out on purpose:** the upload request, the protocol, how a message is confirmed or kept as a draft, the size limit, and attaching only on this machine.

### Summary of the change

In openView (sessions.js) Send takes the files as a batch, attach() uploads them and gives them back on any failure, and a read-only text box ignores Send. Tier 1, the lightest of the review levels: one text box, undone by a revert.

### Decision-point inventory

None. The page keeps files and text apart; it decides nothing about a message.

### 1. Over-block

The text box is locked while files upload. An upload that never ends keeps it locked until the page is loaded again; the text can still be copied.

### 2. Under-block

The line "Sending…" stays after a message is confirmed, before and after this change. That is another fault and is not repaired here.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that uploads files and hands the message on.

### Framework generality

No difference: the text box is the same for a session on any framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The button, the keyboard, pasting and dropping files all use the same tray and gain the change. Drafts that could not be confirmed work as before.

### 6. External surfaces

The text box of an open session on the page Sessions in the dashboard. No route, request format or stored data changes. Who may write to a session does not change.

### 6b. Operator-surface quality

No control is moved or added. "Send" stays the primary action. The text box uses the read-only state it already has while a message is being sent, and the line above it says what is being attached. No raw values or ids are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

What you add stays yours until you send it.

1. Clear visual hierarchy: the waiting file stands right above the text box.
2. One obvious next action: "Send".
3. Calm spacing and type: the existing tray and status line.
4. No internal ids or raw formatting: file names and plain words.
5. Polish matched across surfaces: one text box serves phone and computer.

The pictures show the page of both versions with made-up data, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone. The terminal is empty because its program was not loaded.

A second file added while the first was uploading, after the message was sent: before, the tray is empty, because the file went along; after, it waits.

Phone

- Before: upgrades/side-effects/shots/a-later-file-stays-for-the-next-message/before-390.png

![Before: Phone](shots/a-later-file-stays-for-the-next-message/before-390.png)

- After: upgrades/side-effects/shots/a-later-file-stays-for-the-next-message/after-390.png

![After: Phone](shots/a-later-file-stays-for-the-next-message/after-390.png)

Computer

- Before: upgrades/side-effects/shots/a-later-file-stays-for-the-next-message/before-1280.png

![Before: Computer](shots/a-later-file-stays-for-the-next-message/before-1280.png)

- After: upgrades/side-effects/shots/a-later-file-stays-for-the-next-message/after-1280.png

![After: Computer](shots/a-later-file-stays-for-the-next-message/after-1280.png)

### 7. Multi-machine posture

No state. Everything lives in the open page.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A message takes along exactly what was there when it was sent. The shipped page of both versions in Chrome on 25 December 2026, dummy files, every upload held and answered by a stand-in. A file added during the upload: before, sent with the first message; after, still in the tray. Ctrl and Enter during the upload, the second upload answered 0.3 seconds later: before, two messages; after, one. A message without files and one with a file nobody touched: the same in both versions.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added. Fewer uploads are made, because a second Send during an upload does nothing.

### Evidence pointers

tests/unit/console-session-attachment-race.test.ts. The shipped page of both versions in Chrome on 25 December 2026, dummy files, every upload held and answered by a stand-in. A file added during the upload: before, sent with the first message; after, still in the tray. Ctrl and Enter during the upload, the second upload answered 0.3 seconds later: before, two messages; after, one. A message without files and one with a file nobody touched: the same in both versions.

### Seen before

- **Searched:** the text box, the code that follows a message until it is confirmed, the tests, open pull requests and waiting changes.
- **Found:** the upload walked the live list of files, and only the button was locked.
- **Differs:** it uses the read-only state the text box already has while a message is being sent. No new control.

### Constitution check

One completed run, 112 standards, two possible points, both answered here; the code stays.

- **Can an upload that never ends keep the text box locked?** Yes, until the page is loaded again, and the record says so. An upload had no time limit before this change either; then the button to send stayed locked and the box could still be written in. New is that the box waits too, because text and files written in between were lost or sent with the wrong message. It opens again after every end of an upload: done, refused, failed or broken off. A time limit was left out on purpose: a slow upload of a large file would be cut off by a guess.
- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page of both versions with made-up files and a stand-in for the server. The page as installed was not part of that. A look at the text box and the row of files on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 9a3498bd on 25 December 2026, and of the differences to 92f2ffd6 and cb6d6086 on the same day. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. Each send takes its own batch out of the tray.
2. Every way out of the upload opens the text box again. A failure puts the batch back in front of later files.
3. The early return covers the button and the keyboard.
4. An upload that never ends keeps the text box locked. There is no time limit, as before for the button.
5. After a failed upload the box opens even if the machine switched typing off meanwhile, until the page is drawn again. The button did the same before. No change needed.
6. The line "Sending…" that stays after a message is confirmed is another fault and gets its own change.
7. In the first run the first case failed with and without the change. The cause was in the test: its stand-in said that the session can be typed into before its connection was open. It now answers like the server. The test also no longer waits a fixed time: it counts the files the page began to read, which is the first step of every upload. Only the test changed; the page is the one that was read.

**Pictures reviewed (Ladder Operations):** before-390.png, after-390.png, before-1280.png and after-1280.png. All four were opened by the reviewer.

Tier 1. Runtime file: dashboard/console/sessions.js. Test file: tests/unit/console-session-attachment-race.test.ts.

- **Harm removed.** Send first uploads the files and then sends the message. What you do in that time went wrong. A file added after Send went out with the first message. Ctrl or Cmd and Enter could send the same message twice. If the first of two files was removed, it was sent all the same and the second one was lost. Text typed meanwhile was lost. Found by trials on 25 December 2026. Nobody has reported it.
- **Smallest change.** Send takes its own files out of the tray; a later file waits for the next message. Until the upload is over the text box is read-only and Send does nothing. If an upload fails, text and files come back in the old order.
- **Left out on purpose.** The upload request, the protocol, how a message is confirmed or kept as a draft, the size limit, and attaching only on this machine.
- **Over-block and under-block.** Over-block: the text box is locked while files upload; an upload that never ends keeps it locked until the page is loaded again. There was no time limit before either. Under-block: none known.
- **Failure.** If an upload is refused, a file cannot be read or the answer is not understood, nothing is sent, the box opens again, and text and files are back.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. Everything lives in the open page.
- **External surfaces.** The text box of an open session on the page Sessions in the dashboard. No route, request format or stored data changes. Who may write to a session does not change.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the text box, the code that follows a message until it is confirmed, the tests, open pull requests and waiting changes.
- **Found:** the upload walked the live list of files, and only the button was locked.
- **Differs:** it uses the read-only state the text box already has while a message is being sent. No new control.

### Constitution check

One completed run, 112 standards, two possible points, both answered here; the code stays.

- **Can an upload that never ends keep the text box locked?** Yes, until the page is loaded again, and the record says so. An upload had no time limit before this change either; then the button to send stayed locked and the box could still be written in. New is that the box waits too, because text and files written in between were lost or sent with the wrong message. It opens again after every end of an upload: done, refused, failed or broken off. A time limit was left out on purpose: a slow upload of a large file would be cut off by a guess.
- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page of both versions with made-up files and a stand-in for the server. The page as installed was not part of that. A look at the text box and the row of files on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Framework generality

No difference: the text box is the same for a session on any framework, claude-code, codex-cli or gemini-cli.

## Member: The Notifications page shows the half that arrived when the other one fails

- **Harm:** the page reads your push choices and your notices. If one of the two failed, the other one was hidden too, although it had arrived. Found by a trial on 25 December 2026. Nobody has reported it.
- **Smallest change:** each read keeps its own result. What arrived is shown, and in the place of the other half stands what could not be read and why.
- **Left out on purpose:** marking a notice read, saving a choice, the PIN, who sees what, and the page when both arrive, when notifications are switched off, or when you are signed out.

### Summary of the change

renderNotifications in notifications.js keeps the result of each read and draws the sections from what arrived. Tier 1, the lightest of the review levels: one page, undone by a revert.

### Decision-point inventory

None. The page shows what the server answered; it decides nothing about a notice.

### 1. Over-block

If one half says that you are signed out, the other half is not shown either, as before.

### 2. Under-block

None known.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that draws the page.

### Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Marking a notice read draws the page again, but only while it is still the page on the screen, as before. "Newest notices" leads out of a page of older notices that cannot be read.

### 6. External surfaces

The page Notifications in the dashboard. No route, request format or stored data changes. Who sees what does not change.

### 6b. Operator-surface quality

No control is moved or added. "Mark read" and the switches appear whenever their own half arrived. The page gives the server's answer as the reason. No raw values or ids are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

What works stays usable on a bad day.

1. Clear visual hierarchy: the notices first, then the choices, as before.
2. One obvious next action: "Mark read" on the notice, or the switch of a choice.
3. Calm spacing and type: the shared note for what could not be read. The tiles have no style of their own on this page, before and after alike; that is a change of its own.
4. No internal ids or raw formatting: plain words and the reason.
5. Polish matched across surfaces: one page serves phone and computer.

The pictures show the page of both versions with made-up notices, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone. At 1280 with failed choices the line about them lies under the first screen, in its own section.

The choices fail. Phone

- Before: upgrades/side-effects/shots/the-half-that-arrived-stays/before-choices-fail-390.png

![Before: The choices fail. Phone](shots/the-half-that-arrived-stays/before-choices-fail-390.png)

- After: upgrades/side-effects/shots/the-half-that-arrived-stays/after-choices-fail-390.png

![After: The choices fail. Phone](shots/the-half-that-arrived-stays/after-choices-fail-390.png)

The choices fail. Computer

- Before: upgrades/side-effects/shots/the-half-that-arrived-stays/before-choices-fail-1280.png

![Before: The choices fail. Computer](shots/the-half-that-arrived-stays/before-choices-fail-1280.png)

- After: upgrades/side-effects/shots/the-half-that-arrived-stays/after-choices-fail-1280.png

![After: The choices fail. Computer](shots/the-half-that-arrived-stays/after-choices-fail-1280.png)

The notices fail. Phone

- Before: upgrades/side-effects/shots/the-half-that-arrived-stays/before-notices-fail-390.png

![Before: The notices fail. Phone](shots/the-half-that-arrived-stays/before-notices-fail-390.png)

- After: upgrades/side-effects/shots/the-half-that-arrived-stays/after-notices-fail-390.png

![After: The notices fail. Phone](shots/the-half-that-arrived-stays/after-notices-fail-390.png)

The notices fail. Computer

- Before: upgrades/side-effects/shots/the-half-that-arrived-stays/before-notices-fail-1280.png

![Before: The notices fail. Computer](shots/the-half-that-arrived-stays/before-notices-fail-1280.png)

- After: upgrades/side-effects/shots/the-half-that-arrived-stays/after-notices-fail-1280.png

![After: The notices fail. Computer](shots/the-half-that-arrived-stays/after-notices-fail-1280.png)

### 7. Multi-machine posture

No state. Both lists are read each time the page opens, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

One failed read no longer hides the other half, and nothing is claimed that was not read. The shipped page of both versions in Chrome on 25 December 2026, made-up notices, five situations. The choices fail: before one sentence; after the notice, "Mark read" and the reason. The notices fail: before one sentence; after the choices and the reason, no number. Both fail for different reasons: before one reason; after both. Both arrive, and switched off: the same in both versions. The page is drawn by dashboard/console/console.js:878, and again after "Mark read".

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/console-notifications-partial.test.ts. The shipped page of both versions in Chrome on 25 December 2026, made-up notices, five situations. The choices fail: before one sentence; after the notice, "Mark read" and the reason. The notices fail: before one sentence; after the choices and the reason, no number. Both fail for different reasons: before one reason; after both. Both arrive, and switched off: the same in both versions. The page is drawn by dashboard/console/console.js:878, and again after "Mark read".

### Seen before

- **Searched:** the page, both routes on the server, the tests, open pull requests and waiting changes.
- **Found:** both reads were awaited together, so one failure ended the drawing of the page.
- **Differs:** the general word "Automated notice" and the shared look for notes exist already and are used. No new control.

### Constitution check

One completed run, 112 standards, one possible point, right and answered here; the code stays.

- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page of both versions with made-up notices in five situations. The page as installed was not part of that. A look at the page on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at 38f1eb47 and opened all eight pictures, and confirmed the one changed line of the test at d8820e8e. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. Each read keeps its own result. Without the choices there is no switch, no tile and no sentence about the delivery mode. Without the notices there is no number and no "No unread notices"; the filter stays.
2. Switched off is still one sentence: both routes answer with the same words then.
3. Signed out on either read gives that sentence only, also when the answer is not JSON.
4. If both fail for different reasons the overview has no tile. Its shared code allows that.
5. "Mark read" and saving a choice keep their requests and refusals. The check that the page is still its own is untouched.
6. No other page uses the changed function.

**Pictures reviewed (No Security Stalls):** before-choices-fail-390.png, after-choices-fail-390.png, before-choices-fail-1280.png, after-choices-fail-1280.png, before-notices-fail-390.png, after-notices-fail-390.png, before-notices-fail-1280.png and after-notices-fail-1280.png. All eight were opened by the reviewer. The tiles whose number and label run together are older than this change.

Tier 1. Runtime file: dashboard/console/notifications.js. Test file: tests/unit/console-notifications-partial.test.ts.

- **Harm removed.** The page reads your push choices and your notices. If one of the two failed, the other one was hidden too, although it had arrived. Found by a trial on 25 December 2026. Nobody has reported it.
- **Smallest change.** Each read keeps its own result. What arrived is shown, and in the place of the other half stands what could not be read and why.
- **Left out on purpose.** Marking a notice read, saving a choice, the PIN, who sees what, and the page when both arrive, when notifications are switched off, or when you are signed out.
- **Over-block and under-block.** Over-block: if one half says that you are signed out, the other half is not shown either, as before. Under-block: none known.
- **Failure.** The half that failed is named with its reason. An answer without its list counts as not read. If both fail for one reason, that reason stands there alone.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. Both lists are read each time the page opens, as before.
- **External surfaces.** The page Notifications in the dashboard. No route, request format or stored data changes. Who sees what does not change.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the page, both routes on the server, the tests, open pull requests and waiting changes.
- **Found:** both reads were awaited together, so one failure ended the drawing of the page.
- **Differs:** the general word "Automated notice" and the shared look for notes exist already and are used. No new control.

### Constitution check

One completed run, 112 standards, one possible point, right and answered here; the code stays.

- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page of both versions with made-up notices in five situations. The page as installed was not part of that. A look at the page on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

## Member: The feedback review goes on until an account reaches 95 percent

### Summary of the change

Harm. The review of feedback reports stood still because no subscription account it may use was under 75 percent of its week: eight failed runs in a row on December 25, and at least three on December 23, when one account was chosen by name. The retry after a failure found nothing due and counted as a success, so the fault looked healed each time.
Smallest change. The limit is 95 percent, held in one constant that the account choice, the booking of a call and the sorting step share. A run that finds nothing due only because a refusal put the reports back is reported as failed.
Left out. A setting for the number, the retry rules of the scheduler, and the same limit in the ecosystem ideas service, which nobody reported.

### Decision-point inventory

No new decision. Two fixed checks change: the share at which an account is refused, and the result of a run that had nothing due within fifteen minutes after a refusal. No model call.

### 1. Over-block

Less than before. An account at 95 percent or more is still refused. A run is called degraded only while the last answer of the account choice is a refusal younger than fifteen minutes and nothing is due.

### 1b. Simplest robust route

Raise the number and hold it once. Keep.
Make it a setting. Cut: nobody asked to change it, and one more setting can be wrong.
Take the limit out. Cut: a call on a full account fails, and the refusal with a name is easier to see.
Change the retry of the scheduler. Cut: the run itself knows why it found nothing.

### 2. Under-block

Between 75 and 95 percent the review now competes with other work for the same account. It takes the least used account of those it has just read, and the daily cap on calls is unchanged. The refusal is remembered in the program only, so the first empty run after a restart can still count as nothing to do.

### 3. Level-of-abstraction fit

The number stands beside the code that reads the usage. The store and the sorting step take it from there, so the choice and the booking cannot disagree.

### Framework generality

The account choice serves Codex accounts only, as before. No session is launched or addressed.

### 4. Signal and authority

The refusal still only defers. It never approves a group and never takes the approval of the owner away. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment by a model.

### 5. Interactions

The automatic extra runs of the sorting step keep their distance of ten points and now stop at 85 instead of 65. Until now the empty retry after a minute counted as success and ended the retries of the scheduler. Now they go on, after 1, 5, 15 and 30 minutes and after 1 and 2 hours, at most six, beside the half-hourly run. They make no model call; those that find the groups due again read the account usage. Failures in a row are now counted as such, so the ordinary failure notice of the scheduler can come when no account has room. That is wanted. The count of failed runs in a row counts only runs that asked for an account, as before.

### 6. External surfaces

The approval card of the sorting step shows the limit and now says 95. The status of the drain and the job history show readiness-account-refused for the runs in between.

### 7. Multi-machine posture

Only the machine that owns the drain reviews. Each machine reads its own accounts, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Installed agents

The change is in the server program and works after the next update. The update step still writes the guide sentence with 75 into older instruction files that lack that paragraph. It decides nothing, the number that counts is in the code; the sentence goes along with the next change of the migrator.

### Conclusion

Tier 1. One number in one place and one honest result, reversible with one revert.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, enforcement existing: the review stays under the fixed daily cap on calls, and a refusal puts the reports back for fifteen minutes.

### Evidence pointers

tests/unit/feedback-factory/triage-account-selector.test.ts holds both sides of the new limit for the automatic choice and the pinned account. tests/unit/feedback-factory/triage-arbiter.test.ts holds them for the booking of a call. tests/unit/feedback-factory/drain-readiness-account.test.ts follows a refusal, the empty retry, the recovery and a healthy empty run.
On the old code exactly twelve cases fail: eight unit and four integration. The plan said nine. Three of the four integration cases fail only because the first one, which gives the approval of the owner, stops early.
Older cases changed on purpose: values that stood for a full account were 75, 80, 88, 90 or 93 and are now 95 to 97, and the expected limit is 95.

### Seen before

- **Searched:** the account choice, the drain, the sorting step, their tests and specs, open and recent changes on these files.
- **Found:** #3914 brought the choice of a verified account into the review, #4889 lets the owner set accounts aside. docs/specs/feedback-triage-pool-quota.md fixed the 75 percent rule.
- **Differs:** the rule was written when one account was read. Now the least used of all accounts is taken, and when all pass 75 percent the reserve only expires. The rule of the owner of December 15 is to use at least 95 percent of every account. That spec and docs/specs/feedback-triage-and-execution.md still say 75: they describe the first version, the constant holds.

### Constitution check

The change serves the standard Close the Loop: a report must come up for review until it is decided, and a held-up review must not look healthy.
One run on this record on December 25, completed, 112 rules, four possible violations. No code was changed.

- **Judgment within floors.** The limit is the exact share up to which the owner wants every account used. The fifteen minutes are the time for which the program itself puts the reports back, now one constant for both. The ten points of distance are unchanged.
- **Migration parity.** The behaviour reaches every agent with the program. Only one guide sentence in older instruction files is late, as said above.
- **Framework-agnostic.** The review is approved for one model that runs on Codex accounts. That was so before and is not widened here.
- **Multi-machine.** Only the machine that owns the drain reviews, and it must read the accounts it can really use there. As before.

### Second-pass review

**Reviewer:** No Security Stalls (echo-no-security-stalls), who did not write the change

**Verdict:** PASS on the code, by reading (0dea7954). No Security Stalls, a session that did not write the change, read the code at 6d8fbef8 and passed the final code 86900e24 (28c94322), which is the same without one guide sentence in the migrator. The reviewer confirmed that the constant reaches every place that refuses an account, that the empty run is healthy again after the next admission, and asked for the sentences on the retries and the specs. No type check or test by the reviewer.
