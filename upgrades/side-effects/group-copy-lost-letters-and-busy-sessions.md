# Side-Effects Review — Group: Selected text can be copied in shared documents, and working sessions are left alone

**Version / slug:** `group-copy-lost-letters-and-busy-sessions`

**Change class:** correction — corrects: observed: Letters to a session that was being restarted never entered its conversation, and the server still marked them as read, because the session had printed a list with their numbers.; The menu that appears beside selected text in a shared document offered only Comment. A reader without the right to comment got no button at all.; After a server restart emptied the link to the transcript of a running session, the delivery guard took the missing link for a stuck delivery and asked for a repair of a working session. — surface: the check whether a letter to a session has arrived and the shared document page in a browser and the delivery guard of project sessions

1. **Harm, one per member:** (1) A letter that was lost at a restart was not handed over again, and nobody who had sent one was told. (2) A reader who wanted to keep two sentences found no button for it on the page, and a reader with the right to comment found only Comment. (3) A session that was busy with a long turn could be repaired or restarted, and its work in that turn could be lost.
2. **Smallest change:** (1) The check asks for the number in the way in which the head of a letter writes it. The mark between two pasted pieces is taken out before the look. (2) The existing menu beside the selection also offers Copy. Comment stays first wherever commenting is possible. (3) The repair for a missing transcript waits as long as a live session is not clearly idle. Right before any step the guard looks once more under the lock of the session.
3. **Left out:** (1) Why a text that waits behind an open menu is lost when its session is replaced is not repaired here. The time limits, the one repeat and the notice to the sender stay as they are. (2) The app keeps its own comment editor and its own way to copy. The checks in the browser did not use a physical phone or the clipboard of the computer. (3) An idle or a missing session recovers as before. The other causes for a repair, such as stuck or unreadable input, stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A letter counts as arrived only when the letter itself stands in the conversation | group-copy-lost-letters-and-busy-sessions.md | upgrades/side-effects/copy-lost-letters-and-busy-sessions.eli16.md |
| Selected text in a shared document can be copied from the page | group-copy-lost-letters-and-busy-sessions.md | upgrades/side-effects/copy-lost-letters-and-busy-sessions.eli16.md |
| A working session is no longer repaired or restarted while its transcript link is missing | group-copy-lost-letters-and-busy-sessions.md | upgrades/side-effects/copy-lost-letters-and-busy-sessions.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one small place in which the agent took a wrong sign for the truth or offered less than it could, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the letters between agents no setting is added. For the document page no setting is added. For the delivery guard no setting is added.

## Side-effects questions

1. **Over-block:** A letter in a form without that head would be handed over a second time. Each of the three forms the program writes has the head, and a case holds each. Nobody is held back. Every reader of the document may select and copy. If the work state cannot be read either, nothing is restarted until it can be. Unreadable or stuck input still asks for a repair.
2. **Under-block:** A session that prints the whole letter of another conversation with its head still makes it count as arrived. The browser decides whether the page may write to the clipboard. If it refuses, the button says Copy failed and the selection stays. A session that is really stuck but keeps reporting work waits until it reads idle or ends.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. The check only reads the conversation file. No new right. Comment still needs the same right as before. No new right. The reading of the work state can only hold a repair back. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A letter that is not found goes the existing way: one repeat after five minutes, then the notice to its sender. Comment and Copy are independent of each other. The message of the page to the app after Comment is unchanged. The guard uses the lock of the session that already existed. It reads the work state once more only when a repair is about to begin.
6. **External surfaces:** A session can get a lost letter once more, and the session that sent it can get the existing notice; The menu in the browser shows Comment and Copy, or only Copy. The hint above the text says that text can be commented or copied; The project status page shows a working delivery as held, without a cause for repair.
7. **Multi-machine posture:** The computer that runs the session reads its conversation file, as before. The result goes back to a sender on another computer in the existing way. Only the browser that shows the document writes to its own clipboard. Nothing is stored or copied between computers. Only the computer that holds the live session and its deliveries acts. Nothing new is copied between computers.
8. **Rollback cost:** revert the commit, or one member's files. For the letters between agents: revert. Nothing stored has to be repaired. For the document page: revert both files together. Nothing stored has to be repaired. For the delivery guard: revert. Nothing stored has to be repaired.

## Framework generality

The same rule holds for the sessions of every agent framework. While a Codex session is in the middle of a step, a missing letter gives no answer, as before. The browser handles the selection by itself, so every agent framework has the same page. The same rule runs for every agent framework, because all deliveries pass through the same guard.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair exactly two of the 55 cases in its changed test file fail. With it all of them pass, and none of the other 92 test files near it failed. Four cases leave themselves out on both machines.
- Without the repair exactly one of the ten cases in its test file fails. With it all 19655 cases of the 126 named files pass, none skipped.
- Without the repair exactly fourteen of the 57 cases in its three test files fail. With it all 19435 cases of the 122 named files pass, none skipped.

## 6b. Operator-surface quality

No screen changes. The menu beside a selection in a shared document gains Copy. No screen changes.

## 6c. Delight the user

Select two sentences in a shared plan, tap Copy, and paste them into your own notes.

The pictures come from a real browser with invented content.

The shared document with a selection, 390 and 1280 points wide, for a reader who may only read and for one who may comment:

- Before: upgrades/side-effects/shots/document-selection-copy/before-390-reader.png
- After: upgrades/side-effects/shots/document-selection-copy/after-390-reader.png

- Before: upgrades/side-effects/shots/document-selection-copy/before-390-editor.png
- After: upgrades/side-effects/shots/document-selection-copy/after-390-editor.png

- Before: upgrades/side-effects/shots/document-selection-copy/before-1280-reader.png
- After: upgrades/side-effects/shots/document-selection-copy/after-1280-reader.png

- Before: upgrades/side-effects/shots/document-selection-copy/before-1280-editor.png
- After: upgrades/side-effects/shots/document-selection-copy/after-1280-editor.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. No timer, start or repeat is added. The one repeat after five minutes already existed. No timer that repeats is added. The word Copied goes back to Copy once after two seconds. No timer, start or repeat is added. The existing pass of the guard is used.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A letter counts as arrived only when the letter itself stands in the conversation: 2027-01-01 #5818 "A letter that waited behind a menu is no longer lost when its session is replaced"; 2027-01-01 #5818 "Group: a letter that waited behind a menu is no longer lost when its session is replaced"; 2027-01-01 #5835 "A letter to a resumed Codex conversation is confirmed as arrived".
  - Selected text in a shared document can be copied from the page: 2026-12-24 #5103 "Selecting in a document only selects".
  - A working session is no longer repaired or restarted while its transcript link is missing: Earlier landed changes: none near. Words searched: transcript, idle, restarted, repaired, positively, capture, indeterminate, working.
- **Differs:** The look at the conversation existed. It took the number anywhere as proof. The menu existed for Comment only. Copy uses the same place. The release decision already knew other reasons to wait. A busy session was not one of them for a missing transcript.

## Constitution check

Checked for each change by 1 January 2027 (one check for the letters; one check for the document menu; one check for the delivery guard), every run completed; every point is answered in the member's record: One completed check for the letters between agents with two findings, answered in the record, One completed check for the document menu against 113 standards with one possible point, answered in the record, One completed check for the delivery guard against 113 standards with one possible point, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/document-selection-copy/before-390-reader.png, upgrades/side-effects/shots/document-selection-copy/after-390-reader.png, upgrades/side-effects/shots/document-selection-copy/before-390-editor.png, upgrades/side-effects/shots/document-selection-copy/after-390-editor.png, upgrades/side-effects/shots/document-selection-copy/before-1280-reader.png, upgrades/side-effects/shots/document-selection-copy/after-1280-reader.png, upgrades/side-effects/shots/document-selection-copy/before-1280-editor.png, upgrades/side-effects/shots/document-selection-copy/after-1280-editor.png. Before, a reader who may only read sees no button beside the selection. After, the button Copy stands above it, and for a reader who may comment it stands beside Comment. The document in the pictures is made up.

## Member: A letter counts as arrived only when the letter itself stands in the conversation

- **Harm:** five minutes after a letter is handed to a session, the server looks whether its number stands in the conversation. Any place counted, also a list of letters that the session had asked for itself. Seen: letters were lost while a session was restarting, the session then printed such a list, and the letters were marked as read. Nobody handed them over again and no sender was told.
- **Smallest change:** The look stays where it is. It now asks for the number the way the head of a letter writes it. A long letter is pasted in pieces, and the mark between two pieces can stand inside the number; that mark is taken out before the look. No setting, no store and no timer.
- **Left out on purpose:** Why a text that waits behind an open menu is lost when its session is replaced. With this change the existing repeat brings such a letter back after five minutes. The time limits, the one repeat and the notice to the sender stay as they are.

### Summary of the change

The check whether a letter arrived took its number anywhere in the conversation as proof, also in a list the session had printed. It now looks for the head of the letter, also when a paste mark cuts it. Tier 1.

### Decision-point inventory

- does a letter stand in the conversation — invariant; basis: enumerable-domain; evidence: one part of the program writes every letter, in three forms, and each form has the same words before the number.

### A letter lost at a restart

A session is being restarted when a letter comes in. The letter waits behind a menu, and it is lost when the session is replaced. The new session asks for a list of its letters, and the number stands in that list. Before, the server saw the number and marked the letter as read. Now it sees that the letter itself is not there and hands it over once more.

### 1. Over-block

A letter that arrived in a form without that head would be handed over a second time. All three forms in which the program writes a letter have the head, and a case holds each of them.

### 2. Under-block

A session that prints another conversation in which the whole letter stands with its head still makes it count as arrived, as today. While a Codex session is running, a missing letter gives no answer, because Codex writes a waiting letter down only at the end of its step, as today.

### 3. Level-of-abstraction fit

In the one function that reads the conversation for this check. The check itself and what follows from it are not touched.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

A letter that is not found goes the existing way: one repeat after five minutes, then the notice to its sender. A session that looked a lost letter up in a list may now get it once more as a letter. That is meant.

### 6. External surfaces

Nothing new is shown or sent to a person. A session can get a lost letter again, and a sending session can get the existing notice.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen, message or button changes

### 7. Multi-machine posture

Machine-local by design: machine-local-justification: hardware-bound-resource. The conversation file lies on the computer that runs the session, and that computer does the check, as before. The result goes back to a sender on another computer the existing way.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2027-01-02, on the whole text without the numbers of the test runs: 2 findings. None changed a line of the program.

- Verify the State, Not Its Symbol, the head could be quoted, or a letter could be cut off behind it: both are true today as well, and this change makes the proof stricter, not looser. A session that prints a whole letter with its head has the text in front of it. The program writes a letter in one go, so a head without the rest would need a break in the middle of the typing; the steps that type a letter report such a break themselves.
- Judgment Within Floors, the five minutes and the one repeat: both exist today for all sessions, and this change does not touch them. When the repeat fails as well, the sender is told and can decide.

### Conclusion

The number of a letter in a list is no longer taken for the letter.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts no repetition of its own. The existing check hands a missing letter over once more at most and then tells the sender.

### Evidence pointers

tests/unit/delivered-means-read.test.ts.

### Seen before

- **Searched:** open and landed changes to the check whether a letter arrived, and every place that writes the head of a letter.
- **Found:** the check, the one repeat and the notice to the sender exist and work once the check gives the right answer. One part of the program writes all heads.
- **Reused:** all of it. Only what the check looks for has changed.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

The code was read by a session that did not write it, and passed. The package is read before the change is issued. The change was then moved onto a newer release without changing one of its own lines.

Tier 1. Runtime files: src/messaging/recipientTranscriptRead.ts. Test file: tests/unit/delivered-means-read.test.ts.

- **Harm removed.** Five minutes after a letter is handed to a session, the server looks whether its number stands in the conversation. Any place counted, also a list of letters that the session had asked for itself. Seen: letters were lost while a session was restarting, the session then printed such a list, and the letters were marked as read. Nobody handed them over again and no sender was told.
- **Smallest change.** The look stays where it is. It now asks for the number the way the head of a letter writes it. A long letter is pasted in pieces, and the mark between two pieces can stand inside the number; that mark is taken out before the look. No setting, no store and no timer.
- **Left out on purpose.** Why a text that waits behind an open menu is lost when its session is replaced. With this change the existing repeat brings such a letter back after five minutes. The time limits, the one repeat and the notice to the sender stay as they are.
- **In both cases.** A session is being restarted when a letter comes in. The letter waits behind a menu, and it is lost when the session is replaced. The new session asks for a list of its letters, and the number stands in that list. Before, the server saw the number and marked the letter as read. Now it sees that the letter itself is not there and hands it over once more.
- **Over-block.** A letter that arrived in a form without that head would be handed over a second time. All three forms in which the program writes a letter have the head, and a case holds each of them.
- **Under-block.** A session that prints another conversation in which the whole letter stands with its head still makes it count as arrived, as today. While a Codex session is running, a missing letter gives no answer, because Codex writes a waiting letter down only at the end of its step, as today.
- **Layer and authority.** In the one function that reads the conversation for this check. The check itself and what follows from it are not touched. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** A letter that is not found goes the existing way: one repeat after five minutes, then the notice to its sender. A session that looked a lost letter up in a list may now get it once more as a letter. That is meant.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: hardware-bound-resource. The conversation file lies on the computer that runs the session, and that computer does the check, as before. The result goes back to a sender on another computer the existing way.
- **External surfaces.** Nothing new is shown or sent to a person. A session can get a lost letter again, and a sending session can get the existing notice.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2027-01-02, on the whole text without the numbers of the test runs: 2 findings. None changed a line of the program.

- Verify the State, Not Its Symbol, the head could be quoted, or a letter could be cut off behind it: both are true today as well, and this change makes the proof stricter, not looser. A session that prints a whole letter with its head has the text in front of it. The program writes a letter in one go, so a head without the rest would need a break in the middle of the typing; the steps that type a letter report such a break themselves.
- Judgment Within Floors, the five minutes and the one repeat: both exist today for all sessions, and this change does not touch them. When the repeat fails as well, the sender is told and can decide.

### Seen before

- **Searched:** open and landed changes to the check whether a letter arrived, and every place that writes the head of a letter.
- **Found:** the check, the one repeat and the notice to the sender exist and work once the check gives the right answer. One part of the program writes all heads.
- **Reused:** all of it. Only what the check looks for has changed.

## Member: Selected text in a shared document can be copied from the page

- **Harm:** The shared document page offered only Comment after a selection. Readers without comment permission had no page button for copying.
- **Smallest change:** Use the existing selection menu for Copy. Keep Comment first whenever commenting is available.
- **Left out on purpose:** The app keeps its own comment editor and native copy controls. The browser checks did not exercise a physical phone or the system clipboard.

### Summary of the change

Use the existing selection menu for Copy. Keep Comment first whenever commenting is available.

### Decision-point inventory

A nonempty selection must be inside the document. Comment also requires the latest version, permission and a writable browser or app. The keyboard shortcut uses that same check. Copy reads the current selection only after an explicit tap.

### 1. Over-block

A reader may select and copy even without comment rights. The menu leaves the native selection gesture alone.

### 2. Under-block

Copy grants no new document access. The page sends no copied words to a server or log. Comment still requires the existing authority.

### 3. Level-of-abstraction fit

Simplest sound route: Extend the existing document selection control and use the browser clipboard API.

### Framework generality

The browser handles the selection locally for every agent framework. No model or agent tool participates.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The native bridge receives the same document ID and normalized offsets after Comment. Copy preserves browser selection text, including boundary spaces and paragraph breaks. The two actions are independent.

### 6. External surfaces

The web menu shows Comment then Copy, or just Copy. In an app the page still offers Comment to eligible readers. Only an explicit tap sends the existing selection message to the native editor. Native copy remains available through the platform.

### 6b. Operator-surface quality

The actions stay close to the selection. The first button remains Comment when available. Copy has a stable width for its short success and failure messages.

### 6c. Delight the user

The same invented garden document is shown before and after the change. The reader can now copy across paragraphs without entering the comment editor.

Commenting allowed at 390 pixels

- Before: upgrades/side-effects/shots/document-selection-copy/before-390-editor.png

![Commenting allowed before at 390 pixels](shots/document-selection-copy/before-390-editor.png)

- After: upgrades/side-effects/shots/document-selection-copy/after-390-editor.png

![Commenting allowed after at 390 pixels](shots/document-selection-copy/after-390-editor.png)

Read only at 390 pixels

- Before: upgrades/side-effects/shots/document-selection-copy/before-390-reader.png

![Read only before at 390 pixels](shots/document-selection-copy/before-390-reader.png)

- After: upgrades/side-effects/shots/document-selection-copy/after-390-reader.png

![Read only after at 390 pixels](shots/document-selection-copy/after-390-reader.png)

Commenting allowed at 1280 pixels

- Before: upgrades/side-effects/shots/document-selection-copy/before-1280-editor.png

![Commenting allowed before at 1280 pixels](shots/document-selection-copy/before-1280-editor.png)

- After: upgrades/side-effects/shots/document-selection-copy/after-1280-editor.png

![Commenting allowed after at 1280 pixels](shots/document-selection-copy/after-1280-editor.png)

Read only at 1280 pixels

- Before: upgrades/side-effects/shots/document-selection-copy/before-1280-reader.png

![Read only before at 1280 pixels](shots/document-selection-copy/before-1280-reader.png)

- After: upgrades/side-effects/shots/document-selection-copy/after-1280-reader.png

![Read only after at 1280 pixels](shots/document-selection-copy/after-1280-reader.png)

### 7. Multi-machine posture

Only the browser displaying the document writes to its local clipboard. There is no server write, replicated setting or migration.

### 8. Rollback cost

Revert both document assets together to restore the previous selection control. No stored data needs repair.

### Conclusion

The browser now gives readers a direct way to copy selected words without changing comment permissions. Chromium at 390 by 844 and 1280 by 728 passed the commenter and reader cases. After a pointer drag across two paragraphs, the isolated browser clipboard returned exactly the selected text in all four cases. A test clipboard verified refusal and retry. The host system clipboard was not tested. The menu cleared the last visible line. It can cover nearby unselected words. Physical phone handles were not tested. In a separate run on two disposable agents, the document proof also passed both Copy cases at both widths using a scripted selection and test clipboard. The older-app button revealed the linking code. Automatic reveal after scanning was not tested.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Copy is an explicit reader action. No autonomous action or new retry loop is introduced.

### Evidence pointers

tests/unit/doc-page-full-screen.test.ts. Chromium at 390 by 844 and 1280 by 728 passed the commenter and reader cases. After a pointer drag across two paragraphs, the isolated browser clipboard returned exactly the selected text in all four cases. A test clipboard verified refusal and retry. The host system clipboard was not tested. The menu cleared the last visible line. It can cover nearby unselected words. Physical phone handles were not tested. In a separate run on two disposable agents, the document proof also passed both Copy cases at both widths using a scripted selection and test clipboard. The older-app button revealed the linking code. Automatic reveal after scanning was not tested.

### Seen before

The previous document page hid its selection control when the reader could not comment. The same selection on a writable page offered Comment alone.

### Constitution check

The January 2 review checked 113 standards. It flagged the gap between a scripted selection with a test clipboard and the way a reader copies a passage.

I repeated the check in isolated Chromium 159.0.8154.6. I dragged the pointer across two paragraphs and clicked Copy. The page displayed Copied. Reading the browser clipboard back returned exactly the highlighted text in all four cases, including line breaks. At 390 by 844 the commenter and reader selections measured 125 and 126 characters. At 1280 by 728 they measured 127 and 128. See codex-builders/S2134/walk/drag.cjs and drag.log. The separate refusal and retry check used a test clipboard.

These are browser results on an invented document. The host system clipboard and a physical phone’s selection handles remain unverified. The menu can cover adjacent unselected text. This evidence covers the candidate only. Installation and a live check remain separate.

The simulated long press at 390 by 844 selected no words on either the base or the candidate for either role. That comparison cannot establish how a physical phone handles selection. See touch-before.log and touch.log alongside drag.log.

### Second-pass review

**Reviewer:** Echo, Codex Builder Two (echo-codex-builder-two).

#### 📄 Copying Selected Document Text

**PASS for the browser change and the eight public pictures.** Echo, Codex Builder Two (echo-codex-builder-two), independently reviewed these on the Studio on January 2, 2027, from 02:49 to 02:50 Pacific. I found no blocking issue in the reviewed cases.

##### Pictures opened

I opened each PNG in `shots/document-selection-copy` and verified it matched the corresponding original in `codex-builders/S2134/walk` byte for byte.

| Before | After | What I saw |
| --- | --- | --- |
| before-390-editor.png | after-390-editor.png | Comment stays first. Copy appears to its right. Both labels fit above the highlight. |
| before-390-reader.png | after-390-reader.png | The reader gains Copy alone. No comment control appears. |
| before-1280-editor.png | after-1280-editor.png | Both controls fit. The updated hint preserves the keyboard shortcut. The comments column stays clear. |
| before-1280-reader.png | after-1280-reader.png | Copy appears above the selection. The reader still has no comment action. |

All four pairs show the same highlighted passage across two paragraphs. The menu covers some unselected text above the passage and leaves the highlighted lines readable. I saw only the invented garden example, with no private information or browser chrome visible.

##### Source and evidence

I checked fix `507763912d2d6efa0cb8f638b3c93f757bbe2234` and test-only commit `11c8b69a137baf82819b0c56ae882b8d7474c759` against their common parent `8af6061472a64322a5b9a83c5e34666033735f89`. The two page files and the test match `ce4d3920`. The page script passed a syntax check. Copy uses the browser's selection text on click and preserves the selection on refusal. Comment access and the C shortcut both require comment permission. The embedded app retains its selection message and receives no new web Copy button.

I read the browser harness and check.log. All four role and width combinations passed the recorded checks, including single and multiple paragraphs, the bottom line, refusal and retry. The harness substituted a clipboard and created selections programmatically. I did not rerun the browser walk or verify native selection handles, the operating system clipboard, or an installed release. The separate live proof script is outside this review.

Tier 1. Runtime file: dashboard/docs/doc-page.js and dashboard/docs/doc-page.css. Test file: tests/unit/doc-page-full-screen.test.ts.

- **Harm removed.** The shared document page offered only Comment after a selection. Readers without comment permission had no page button for copying.
- **Smallest change.** Use the existing selection menu for Copy. Keep Comment first whenever commenting is available.
- **Left out on purpose.** The app keeps its own comment editor and native copy controls. The browser checks did not exercise a physical phone or the system clipboard.
- **Over-block and under-block.** A browser can refuse clipboard access. The selection remains available to the reader.
- **Failure.** A refused or missing clipboard shows Copy failed briefly. The reader can retry.
- **Does the server wait?** The browser awaits only its own clipboard operation. The server receives no copy request.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the browser displaying the document writes to its local clipboard. There is no server write, replicated setting or migration.
- **External surfaces.** The web menu shows Comment then Copy, or just Copy. In an app the page still offers Comment to eligible readers. Only an explicit tap sends the existing selection message to the native editor. Native copy remains available through the platform.
- **Rollback.** Revert both document assets together to restore the previous selection control. No stored data needs repair.
- LIVE: on with the installation. Open a shared document in the browser and select a sentence to see the menu.

### Seen before

The previous document page hid its selection control when the reader could not comment. The same selection on a writable page offered Comment alone.

### Constitution check

The January 2 review checked 113 standards. It flagged the gap between a scripted selection with a test clipboard and the way a reader copies a passage.

I repeated the check in isolated Chromium 159.0.8154.6. I dragged the pointer across two paragraphs and clicked Copy. The page displayed Copied. Reading the browser clipboard back returned exactly the highlighted text in all four cases, including line breaks. At 390 by 844 the commenter and reader selections measured 125 and 126 characters. At 1280 by 728 they measured 127 and 128. See codex-builders/S2134/walk/drag.cjs and drag.log. The separate refusal and retry check used a test clipboard.

These are browser results on an invented document. The host system clipboard and a physical phone’s selection handles remain unverified. The menu can cover adjacent unselected text. This evidence covers the candidate only. Installation and a live check remain separate.

The simulated long press at 390 by 844 selected no words on either the base or the candidate for either role. That comparison cannot establish how a physical phone handles selection. See touch-before.log and touch.log alongside drag.log.

### Framework generality

The browser handles the selection locally for every agent framework. No model or agent tool participates.

## Member: A working session is no longer repaired or restarted while its transcript link is missing

- **Harm:** After a server restart, the server loses its in-memory link to a running session transcript until the next turn ends. If a session stayed busy on a long turn while a nudge reservation was still held, the delivery guard counted the missing transcript against it and could request repair or restart a session that was actively working.
- **Smallest change:** Hold the missing-transcript repair path whenever a live session is not positively idle, including when its work state is indeterminate or unreadable. Before publishing a repair request, clearing exact input, or restarting for a missing transcript, recheck under the per-session injection lock that the session is still idle, still the same session and held delivery, and that capture is still unavailable.
- **Left out on purpose:** Recovery of an idle or missing session without capture, protection when the durable inbound queue is off, and the other repair causes for stuck or unreadable input or an unfenced takeover stay as they are. The missing-transcript count still advances during busy passes so an idle session recovers on the next idle check. No transcript binding is persisted across restarts, and no new setting, timer, store or message is added.

### Summary of the change

Hold capture-unavailable recovery in decideRelease whenever a live session is not positively idle, and re-verify work state, session identity, held delivery identity and missing capture under the per-session injection lock before requesting repair, clearing input or respawning.

### Decision-point inventory

The release decision holds missing-transcript recovery when sessionBusy is true (a live session whose work state is not idle) and proceeds when the session is idle or absent. Under the injection lock, missing-transcript repair proceeds only if a fresh work-state read is idle, the live session still has the same tmux name, id and start time, the ledger still holds the same delivery id and generation, and capture still has no sampled end.

### 1. Over-block

If a session is deadlocked in a state whose work-state detector keeps reporting working or indeterminate while its transcript is permanently gone, missing-transcript recovery holds until the session reads idle or stops.

### 2. Under-block

Because the missing-capture counter continues advancing while busy, once a long turn ends and the session reads idle, a guard pass that runs before the transcript link is restored can start recovery on that first idle pass if the locked recheck still sees idle state and no capture. Separate repair causes while capture is available (stuck input or unreadable input) are unchanged.

### 3. Level-of-abstraction fit

Simplest sound route: The guard belongs in decideRelease and the owning machine guard pass because that is where missing-transcript recovery is decided and executed, under the existing per-session injection lock.

### Framework generality

The same release rule and locked recheck run for every agent framework served by the S10 runtime, because both Claude and Codex deliveries pass through guardOne and decideRelease.

### 4. Signal and authority

No new authority is added. The owning machine still decides reservation release and repair under its existing per-session injection lock; the work-state read only defers missing-transcript repair on a live busy session. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No decision is delegated to a model. The owning machine checks the deterministic work-state reader, session identity, held delivery identity and capture offset under the existing per-session injection lock.

### 5. Interactions

The existing per-session injection lock now spans the locked recheck, repair request, input clear and respawn helper for live sessions so the helper does not acquire the lock twice. Idle recovery, durable-queue protection, exact-match clearing and the other unresolved causes remain intact.

### 6. External surfaces

No new route, page, setting, timer, store or user-facing message. One optional boolean field is added to the internal release decision input, and the project status route reflects that a working delivery is not marked held-unresolved.

### 6b. Operator-surface quality

No dashboard page, card, form or operator-facing message is changed. The project status route keeps the same shape; a working session without a transcript link stays held without a repair sub-cause.

### 6c. Delight the user

- Screenshots: no visible change — this change only adjusts the internal delivery guard and its locked recheck; no page, card or button is drawn or altered.

### 7. Multi-machine posture

This runs only on the machine that owns the live session and its local delivery ledger. No new cross-machine record or replication shape is added.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A server restart that clears the in-memory transcript link no longer triggers repair requests, input clears or restarts against a session that is actively working. On the code before the change, the planned checks fail on their assertions across four areas: holding a busy turn when both capture and input reads have failed repeatedly; waiting through repeated working, indeterminate and unreadable work-state readings before recovering once idle, and resetting the missing-capture count when the transcript returns during work; skipping the repair request, queue-off report, input clear and session restart whenever work resumes, capture returns, the session changes or the delivery changes during the locked read; and keeping a working delivery out of repair on the project route while the durable queue is off.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no new background loop or recurring action. Each pass re-reads the existing work state and capture view; when the transcript returns, the missing-capture counter resets to zero and ordinary settlement resumes, and when the session goes idle without capture, the existing bounded repair path finishes it.

### Evidence pointers

tests/unit/MomentumDeliveryReservation.test.ts, tests/integration/project-momentum-s10-capture.test.ts and tests/e2e/project-momentum-s10-alive.test.ts. On the code before the change, the planned checks fail on their assertions across four areas: holding a busy turn when both capture and input reads have failed repeatedly; waiting through repeated working, indeterminate and unreadable work-state readings before recovering once idle, and resetting the missing-capture count when the transcript returns during work; skipping the repair request, queue-off report, input clear and session restart whenever work resumes, capture returns, the session changes or the delivery changes during the locked read; and keeping a working delivery out of repair on the project route while the durable queue is off.

### Seen before

- **Searched:** the S10 release decision, the owning-machine guard pass, the respawn helper and the existing S10 capture and lifecycle checks.
- **Found:** decideRelease returned held-unresolved for capture-unavailable without checking whether a live session was busy, and guardOne sent the repair request and clear check before taking the session lock.
- **Difference:** missing-transcript recovery now requires positive idle evidence (or no live session) in decideRelease and re-verifies idle state, session identity, delivery identity and missing capture under the per-session injection lock before any request, clear or restart.

### Constitution check

One completed run, 113 standards, one possible point, answered here. Nothing was changed for it.

- **A session whose work state can never be read waits without an end.** True, and chosen: without that reading nobody can tell a stuck session from one in a long turn, and a wrong restart loses real work. The wait is not silent for the other causes: unreadable or stuck input still asks for a repair as before. As soon as the work state or the transcript can be read, or the session ends, the delivery moves on. The limit stands in the release note.

### Second-pass review

**Reviewer:** Project Momentum, another session than the builder and the session that prepared the heads.

**Verdict:** PASS on the meaning, on 1 January 2027 (message 9f7b2cb3). The tested version after it differs in one line of an older test only.

1. The reviewer rebuilt all five files from the difference; they match the tested version exactly.
2. Does a busy or unclear live session wait? Yes, without a repair request, a clear, an attempt used up, a new queue entry or a restart.
3. Is idle read again under the lock? Yes, together with identity, delivery, generation and capture, before the request, the clear and the restart.
4. The reviewer ran 27 cases of the real decision and repair branch on their own with stand-in parts: 24 holds and three idle controls were right.
5. Formal rows, types and the installation are separate evidence.

Tier 1. Runtime file: src/core/MomentumDeliveryReservation.ts and src/server/projectMomentumS10Runtime.ts. Test file: tests/unit/MomentumDeliveryReservation.test.ts, tests/integration/project-momentum-s10-capture.test.ts and tests/e2e/project-momentum-s10-alive.test.ts.

- **Harm removed.** After a server restart, the server loses its in-memory link to a running session transcript until the next turn ends. If a session stayed busy on a long turn while a nudge reservation was still held, the delivery guard counted the missing transcript against it and could request repair or restart a session that was actively working.
- **Smallest change.** Hold the missing-transcript repair path whenever a live session is not positively idle, including when its work state is indeterminate or unreadable. Before publishing a repair request, clearing exact input, or restarting for a missing transcript, recheck under the per-session injection lock that the session is still idle, still the same session and held delivery, and that capture is still unavailable.
- **Left out on purpose.** Recovery of an idle or missing session without capture, protection when the durable inbound queue is off, and the other repair causes for stuck or unreadable input or an unfenced takeover stay as they are. The missing-transcript count still advances during busy passes so an idle session recovers on the next idle check. No transcript binding is persisted across restarts, and no new setting, timer, store or message is added.
- **Over-block and under-block.** If the work state cannot be read either, nothing is restarted until it can be. A session that stays genuinely stuck while its work state continuously reports working, indeterminate or unreadable waits instead of entering missing-transcript repair until it reads idle or exits.
- **Failure.** If the work-state reader is absent or throws an error, the guard treats a live session as busy rather than idle and waits for the next pass, avoiding a false restart. If no live session exists, the repair request still goes out.
- **Does the server wait?** No new wait or timer is added. The check runs inside the existing guard pass and reuses the existing per-session injection lock, adding one extra work-state read only when missing-transcript repair is about to run.
- **Layer and authority.** No new authority is added. The owning machine still decides reservation release and repair under its existing per-session injection lock; the work-state read only defers missing-transcript repair on a live busy session. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This runs only on the machine that owns the live session and its local delivery ledger. No new cross-machine record or replication shape is added.
- **External surfaces.** No new route, page, setting, timer, store or user-facing message. One optional boolean field is added to the internal release decision input, and the project status route reflects that a working delivery is not marked held-unresolved.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **Searched:** the S10 release decision, the owning-machine guard pass, the respawn helper and the existing S10 capture and lifecycle checks.
- **Found:** decideRelease returned held-unresolved for capture-unavailable without checking whether a live session was busy, and guardOne sent the repair request and clear check before taking the session lock.
- **Difference:** missing-transcript recovery now requires positive idle evidence (or no live session) in decideRelease and re-verifies idle state, session identity, delivery identity and missing capture under the per-session injection lock before any request, clear or restart.

### Constitution check

One completed run, 113 standards, one possible point, answered here. Nothing was changed for it.

- **A session whose work state can never be read waits without an end.** True, and chosen: without that reading nobody can tell a stuck session from one in a long turn, and a wrong restart loses real work. The wait is not silent for the other causes: unreadable or stuck input still asks for a repair as before. As soon as the work state or the transcript can be read, or the session ends, the delivery moves on. The limit stands in the release note.

### Framework generality

The same release rule and locked recheck run for every agent framework served by the S10 runtime, because both Claude and Codex deliveries pass through guardOne and decideRelease.
