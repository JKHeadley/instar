# Side-Effects Review — Group: restoring the oldest backup brings its files back, and a removed computer leaves no open page

**Version / slug:** `group-honest-restore-and-empty-page`

**Change class:** correction — corrects: observed: on 27 December 2026, with the installed program and made-up files, the oldest backup was restored, the memory stayed as it was, the backup was gone and no error came; on 27 December 2026 a list of conversations stayed readable after its computer was removed — surface: what a person gets back from a backup and a dashboard page that is open on a linked computer

1. **Harm, one per member:** (1) Before a restore the program makes a safety backup, and that one cleans up old backups. At the limit it removed the oldest, also when that was the one being restored. The restore then skipped every missing file and reported success. Shown on 27 December 2026 with made-up files. (2) Whoever sits at a removed computer can read what an open page still shows. Seen on 27 December 2026 with invented conversations on the real server code: the list stayed readable for 27 seconds, and in a background tab it was still readable when the look ended after 85 seconds. The page then said that it could not check the browser right now, which is not what had happened.
2. **Smallest change:** (1) The clean-up after the safety backup leaves the one being restored, and all files are looked for before anything is written. One file, no new setting. LIVE: on with the installation. (2) The open page asks a question the agent already answers, with the key the computer already has. No new address, no new right, nothing new is stored. LIVE: on with the installation.
3. **Left out:** (1) How many backups are kept, when they are made, what goes into them and which files a restore never brings back stay as they are. (2) Documents that are open in a tab of their own keep what they show until the next click. A computer that is switched off or offline cannot hear of its removal; what stood on its screen stays until it is online again, and opens nothing.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A backup that is being restored stays until it is restored, and a missing file is named first | group-honest-restore-and-empty-page.md | upgrades/side-effects/honest-restore-and-empty-page.eli16.md |
| The open page asks whether its link still stands and closes on a clear end | group-honest-restore-and-empty-page.md | upgrades/side-effects/honest-restore-and-empty-page.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one makes a restore bring back what was asked for, and one ends an open page whose computer was removed, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the restore a revert does. For the open page a revert does.

## Side-effects questions

1. **Over-block:** A backup with one missing file is no longer restored in part. A page closes only when the agent says that the link has ended; text typed there and not sent is gone after a removal.
2. **Under-block:** A file in a backup that is there but has a changed content is not noticed, as before. Until the next answered question the open page still shows what it had loaded: up to ten seconds in front and about a minute in the background, or until the agent answers again.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Who may restore is unchanged, and running sessions still prevent it. The open page gets no right; it only gives up what it shows. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The route, the command line and the automatic backups use the same restore and clean-up; they only hand the error on. The console, the older dashboard and the maturation page use the same module, dashboard/console/linked-dashboard.js. The design docs/specs/instar-document-viewer.md and its overview docs/specs/instar-document-viewer.eli16.md describe the new end of an open page.
6. **External surfaces:** One new error text of the restore; An open page of a removed computer says "This computer was removed. Link it again to continue.".
7. **Multi-machine posture:** Each machine has its own backups. The open page asks the machine that serves its address; another machine that does not know the computer answers so, and that closes nothing.
8. **Rollback cost:** revert the commit, or one member's files. The restore works as before; no backup has a new form. An open page ends more slowly again; links, removals and sign-ins are not touched.

## Framework generality

Backups are made and restored the same way for every engine. The open page is the same for every engine.

## Self-action

unbounded-self-action: an open page gets one slow timer that ends with the page; no job is added.

## Tests

- The restore: joined with main, all 1329 cases of 92 files pass (1243 unit, 36 integration, 50 end to end), 3 more are switched off in main itself; without the repair exactly the two new cases fail, "brings back the oldest snapshot although newer ones fill the limit" and "a snapshot with a missing file is refused before anything is written".
- The open page: joined with main, all 2250 cases of 123 files pass, taken over four runs (1988 unit, 159 integration, 103 end to end), none skipped; without the change exactly the five new cases fail. In the first runs two of the new cases and some cases of three console files failed; one was a mistake in the new test, which read the sign-in box before it was drawn, and the others ran out of time on a busy machine. The same files pass completely in the later runs.

## 6b. Operator-surface quality

No page changes with the restore. The sign-in box of an open page names the removal; its buttons are the ones from before. Agent proposes, operator approves: the removal itself stays the act of the owner on the phone, and no page removes or links anything by itself.

## 6c. Delight the user

A page on a computer you removed no longer keeps your conversations in sight, and it says plainly why it closed.

The pictures come from a real browser with invented content.

An open page after its computer was removed. Phone:

Before: upgrades/side-effects/shots/open-page-after-removal/before-390.png
After: upgrades/side-effects/shots/open-page-after-removal/after-390.png

An open page after its computer was removed. Computer:

Before: upgrades/side-effects/shots/open-page-after-removal/before-1280.png
After: upgrades/side-effects/shots/open-page-after-removal/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One new timer, on an open page only. The restore starts nothing that repeats. The open page asks at a fixed slow pace, every ten seconds in front and once a minute in the background, with at most one open question and never faster after a failure; the timer goes with the page.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** No second way of restoring is built; an older case that held the opposite is turned around. An ended sign-in already closed a page at its next action; now the page asks by itself.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the restore; one run for the open page), every run completed; every point is answered in the member's record: four possible points for the restore, all answered in the record; the first changed the wording of its conclusion, four points for the open page, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/open-page-after-removal/before-390.png, upgrades/side-effects/shots/open-page-after-removal/after-390.png, upgrades/side-effects/shots/open-page-after-removal/before-1280.png, upgrades/side-effects/shots/open-page-after-removal/after-1280.png. Before: the page keeps its frame and says "Couldn't check this browser right now." with a Retry button. After: the page is empty and the sign-in box says "This computer was removed. Link it again to continue.", with the button "Open with your phone" and the PIN field. Nothing is cut off or overlaps at either width.

## Member: Restoring the oldest backup brings its files back

- **Harm:** before a restore the program makes a safety backup of the present state. That one also cleans up old backups, and when the limit is reached it removes the oldest. If the oldest is the one being restored, its files are gone before one of them is copied. The restore then skipped every missing file and reported success. A person who needs a backup lost it at that moment.
- **Smallest change:** the clean-up after the safety backup leaves the one being restored, and all files are looked for before anything is written. One file, no new setting.
- **Left out on purpose:** how many backups are kept, when they are made, what goes into them and which files a restore never brings back stay as they are.

### Summary of the change

restoreSnapshot() looks for every listed file that a restore would bring back and throws when one is missing, before it writes. createSnapshot() takes `keep` and hands it to pruneSnapshots(), which leaves that backup. The line that skipped a missing file during the copying is gone.

### Decision-point inventory

Two, both by code: is a backup removed by the clean-up, and is a restore started.

### 1. Over-block

A damaged backup is no longer restored in part.

### 2. Under-block

A file that is there but has a changed content is not noticed: a backup holds only names and the total size, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the program that makes and restores backups; its two callers only hand the error on.

### Framework generality

The same for every engine: backups are made and restored by the server and the command line.

### 4. Signal and authority

None. Who may restore is unchanged, and running sessions still prevent it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. No model is asked.

### 5. Interactions

A change that keeps a nightly copy of a backup on a second machine stands on this one: a copy opened there is soon the oldest.

### 6. External surfaces

One new error text of the restore. No route, no setting and no page changes.

### 7. Multi-machine posture

Each machine has its own backups. Nothing is shared or sent.

### 8. Rollback cost

Revert the commit. Nothing that is stored has a new form.

### Conclusion

The backup that is asked for is still there when it is restored, and a file missing from it is named before anything changes. Tried with made-up files. State before: no error, the memory still held the newest text and the backup was gone. With the change: the old text is back; with one file missing the restore refuses, writes nothing and leaves the mark of the last restore as it was.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A restore is started by a person or on their word, never by a timer. For a moment one backup more than the limit stays; the next backup removes it as usual.

### Evidence pointers

tests/unit/backup-manager.test.ts. Tried with made-up files. State before: no error, the memory still held the newest text and the backup was gone. With the change: the old text is back; with one file missing the restore refuses, writes nothing and leaves the mark of the last restore as it was.

### Seen before

- **Searched:** every caller of the restore and of the clean-up: the route, the command line, the automatic backups and the hourly ones.
- **Found:** the clean-up has one caller, the making of a backup. An older test held the opposite on purpose: a missing file was skipped without a word. That case is turned around here.
- **Differs:** no second way of restoring is built.

### Constitution check

One completed run, 113 standards, four possible points, all answered here. The first changed the wording of the conclusion.

- **Is "everything or nothing" more than the look can promise?** Yes, so the conclusion says less now. The look finds a missing file before anything is written. A file with a changed content is not found, and a disk that fails in the middle of the copying leaves some files written; the safety backup from just before holds the earlier state. Both limits are named above.
- **Why is the oldest backup removed by a fixed number at all?** That rule was there before and is not touched. This change only keeps it from removing the one backup somebody is asking for at that moment.
- **Why do the backups stay on one machine?** They do so today, and this change repairs restoring only. A copy on a second machine is a change of its own, already written and read, and it stands on this one.
- **Is it proven where a person uses it?** The fault was seen with the installed program through the same function that the route and the command line call. The cases use real folders and files; only the contents are made up. A restore on a real agent replaces its memory, so nobody does one for a proof.

### Second-pass review

**Reviewer:** No Security Stalls. Not the author. They found the fault.

**Verdict:** PASS on the code, read whole on 27 December 2026. The proof are the runs named in this record.

1. The backup being restored is left by the clean-up of its own safety backup only.
2. The look for missing files runs before anything is written and leaves out what a restore never brings back.
3. The reviewer looked whether the new check could refuse a good backup: in the real backups of one machine no listed file is missing.
4. One damaged file means no restore in part. The reviewer accepted that: a loud stop is better than a false "restored", and the files lie in the folder.

Tier 1. Runtime file: src/core/BackupManager.ts. Test file: tests/unit/backup-manager.test.ts.

- **Harm removed.** Before a restore the program makes a safety backup of the present state. That one also cleans up old backups, and when the limit is reached it removes the oldest. If the oldest is the one being restored, its files are gone before one of them is copied. The restore then skipped every missing file and reported success. A person who needs a backup lost it at that moment.
- **Smallest change.** The clean-up after the safety backup leaves the one being restored, and all files are looked for before anything is written. One file, no new setting.
- **Left out on purpose.** How many backups are kept, when they are made, what goes into them and which files a restore never brings back stay as they are.
- **Over-block and under-block.** A backup with one missing file is refused as a whole, where the rest was restored before without saying what was missing.
- **Failure.** If a file disappears while the files are being copied, the restore stops with an error. Some files are already written then; the safety backup holds the state before.
- **Does the server wait?** No longer than before: one look per file, before the copying that was there already.
- **Layer and authority.** None. Who may restore is unchanged, and running sessions still prevent it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine has its own backups. Nothing is shared or sent.
- **External surfaces.** One new error text of the restore. No route, no setting and no page changes.
- **Rollback.** Revert the commit. Nothing that is stored has a new form.
- LIVE: on with the installation

### Seen before

- **Searched:** every caller of the restore and of the clean-up: the route, the command line, the automatic backups and the hourly ones.
- **Found:** the clean-up has one caller, the making of a backup. An older test held the opposite on purpose: a missing file was skipped without a word. That case is turned around here.
- **Differs:** no second way of restoring is built.

### Constitution check

One completed run, 113 standards, four possible points, all answered here. The first changed the wording of the conclusion.

- **Is "everything or nothing" more than the look can promise?** Yes, so the conclusion says less now. The look finds a missing file before anything is written. A file with a changed content is not found, and a disk that fails in the middle of the copying leaves some files written; the safety backup from just before holds the earlier state. Both limits are named above.
- **Why is the oldest backup removed by a fixed number at all?** That rule was there before and is not touched. This change only keeps it from removing the one backup somebody is asking for at that moment.
- **Why do the backups stay on one machine?** They do so today, and this change repairs restoring only. A copy on a second machine is a change of its own, already written and read, and it stands on this one.
- **Is it proven where a person uses it?** The fault was seen with the installed program through the same function that the route and the command line call. The cases use real folders and files; only the contents are made up. A restore on a real agent replaces its memory, so nobody does one for a proof.

### Framework generality

The same for every engine: backups are made and restored by the server and the command line.

## Member: An open dashboard page empties itself when its computer was removed

- **Harm:** whoever sits at a removed computer can read what an open page still shows. Seen on 27 December 2026 with invented conversations on the real server code: the list stayed readable for 27 seconds, and in a background tab it was still readable when the look ended after 85 seconds. The page then said that it could not check the browser right now, which is not what had happened.
- **Smallest change:** the open page asks a question the agent already answers, with the key the computer already has. No new address, no new right, nothing new is stored.
- **Left out on purpose:** documents that are open in a tab of their own keep what they show until the next click; they are no part of this change. A computer that is switched off or offline cannot hear of its removal: what stood on its screen stays there until it is online again, and opens nothing.

### Summary of the change

linked-dashboard.js asks every ten seconds, once a minute while hidden and at once when shown. linkedDashboard.ts adds “removed” to the refusal it already gave. console.js, index.html and the maturation page empty themselves on that word.

### Decision-point inventory

When the page closes: only on the one plain answer that the link has ended, for the sign-in that is still in use. When it says “removed”: only when the agent’s own record says removed and the link would still have run.

### 1. Over-block

A page closes only when the agent says that the link has ended. Text typed there and not sent is gone after a removal; when a sign-in merely ends, the older dashboard keeps typed text behind the PIN as before.

### 2. Under-block

Until the next answered question the page still shows what it had loaded: with an agent that answers up to ten seconds in front and about a minute in the background; without an answer, or on an offline computer, until the agent answers again.

### 3. Level-of-abstraction fit

Simplest sound route: the question, its signature and the closing of the page are the existing ones; the change asks more often and passes one word on.

### Framework generality

An owner can remove a linked computer from the phone. Its access ends at once. A dashboard page that was still open there went on showing what it had loaded.

### 4. Signal and authority

The owner decides on the phone, as today. The page approves nothing and removes nothing; it only stops showing what its computer may no longer open. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The change adds one timer to an open page that signed in through a link. Closing one tab of a browser signs all its tabs out, as an ended sign-in already did. The page’s renewal of its sign-in every few hours stays.

### 6. External surfaces

The console, the older dashboard and the maturation page, on a computer that signed in through a link. A page opened with the PIN asks nothing.

### 6b. Operator-surface quality

The page has one message and one next step: link the computer again. No number of a record, no route and no name of a setting is on it. Agent proposes, operator approves: the owner removed the computer on the phone; the page only follows.

### 6c. Delight the user

The owner removes a computer and can trust that its screen follows by itself. The pictures come from a real browser with an invented agent and invented conversations.

1. Clear visual hierarchy: what happened, then the two ways back in.
2. One obvious next action: open with the phone.
3. Calm spacing and type: the sign-in box as it was.
4. No internal ids or raw formatting: one plain sentence.
5. In a narrow window everything stands in one column and nothing runs out of the page.

A list of conversations that was open when the computer was removed

- Before: upgrades/side-effects/shots/open-page-after-removal/before-1280.png

![Before: A list of conversations that was open when the computer was removed](shots/open-page-after-removal/before-1280.png)

- After: upgrades/side-effects/shots/open-page-after-removal/after-1280.png

![After: A list of conversations that was open when the computer was removed](shots/open-page-after-removal/after-1280.png)

The same in a narrow window

- Before: upgrades/side-effects/shots/open-page-after-removal/before-390.png

![Before: The same in a narrow window](shots/open-page-after-removal/before-390.png)

- After: upgrades/side-effects/shots/open-page-after-removal/after-390.png

![After: The same in a narrow window](shots/open-page-after-removal/after-390.png)

### 7. Multi-machine posture

The page asks the machine that serves the address, as every request of a linked computer does. Another machine that does not know the computer answers so, and that closes nothing. Nothing is copied between machines.

### 8. Rollback cost

Reverting the commit brings back the slower end of an open page. Links, removals and sign-ins are not touched.

### Conclusion

A removed computer stops showing the dashboard by itself, and says why. In a real browser on the real server code with a stand-in for the phone: link a computer with one approval, open a conversation, remove the computer on the phone and take the time until no title, message or typed text can be read. The same look is made once on the installed version.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The timer goes with the page. After closing, the sign-in is no longer stored in the browser.

### Evidence pointers

tests/unit/linked-dashboard-page.test.ts, tests/unit/console-lifecycle.test.ts, tests/integration/documents-link.test.ts, tests/e2e/documents-link-boundaries.test.ts. In a real browser on the real server code with a stand-in for the phone: link a computer with one approval, open a conversation, remove the computer on the phone and take the time until no title, message or typed text can be read. The same look is made once on the installed version.

### Seen before

- **Measured with a real browser on the real server code, one try each, with invented conversations; from the removal until nothing could be read any more:** the list in front 26.9 seconds before and 5.9 now; one open conversation 3.5 seconds before and now; the list in a background tab still readable after 85 seconds before and gone after 56.3 now; a background tab brought to the front was empty 1.4 seconds later.
- **What is gone:** the titles, the message and half-typed text. The page says “This computer was removed. Link it again to continue.” and offers the phone and the PIN.
- **What closes nothing:** no answer, “try again later”, a machine that does not know the computer, and a refused signature. A page that was unlocked with the PIN since then is left alone.
- **The end of the 30 days is not a removal:** the page closes too, with the words for a link that is no longer there.
- **Found while building and repaired before the first test run:** the maturation page would have loaded itself again and again, because the ended sign-in was still stored. It now signs out in place.
- **Limit:** a page in front asks every ten seconds and a background tab once a minute, so the content goes at the first question the agent answers after the removal, not in the same instant. While the agent does not answer, or another machine answers that does not know the computer, the page keeps what it had loaded, and cannot load anything new. Access itself ends at once, as before.
- **Limit:** the older dashboard goes to the page with the code, which still says that the computer is no longer linked.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named four points; all are answered here.

- **A timer without a brake.** The page asks at a fixed, slow pace and never faster after a failure. It has at most one open question at a time, a hidden page asks once a minute, and the asking ends with the page or with the sign-in. The record says so now.
- **Ten seconds and one minute.** They are choices, not measured limits: ten seconds is short enough for somebody who just removed a computer and watches it, and one minute is the pace to which a browser slows a hidden tab anyway. Both cost one small request. A page that is brought to the front asks at once.
- **A pace is not a promise.** The first version of this record read as if the content were always gone within ten seconds. It is gone at the first question the agent answers after the removal. The record says this now, and names the cases in which no answer comes.
- **Content that stays while nobody answers.** That is the limit from before this change, made shorter and not removed. Emptying a page on every missing answer would throw away typed text and a working page at each short break of the network or restart of the agent. Nothing new can be loaded with a removed computer in that time.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 27 December 2026, read on 0f88d60dbfaf0a51f813d60bb756c749f99994d8

- The second reader, echo-identity-and-security-levels, gives CODE PASS on the same head; that session read which answers may close a page and what the refusal tells.
- Both read that only the agent's plain answer that the link has ended closes a page, and that no answer, a busy answer and another machine's answer do not.
- The first test run found one mistake in a new case: it read the words of the sign-in box before the box was drawn. The case waits for the box now; no product line changed, and the reviewer has carried the pass to this head.
- **Pictures reviewed (c1-emptytab):** before-1280.png, after-1280.png, before-390.png, after-390.png; opened by the reviewer, echo-ladder-operations, not the author, on 27 December 2026: the old and the new page at both widths, only invented data.

Tier 1. Runtime file: src/server/linkedDashboard.ts, dashboard/console/linked-dashboard.js, dashboard/console/console.js, dashboard/index.html, dashboard/maturation/app.js, docs/specs/instar-document-viewer.md, docs/specs/instar-document-viewer.eli16.md. Test file: tests/unit/linked-dashboard-page.test.ts, tests/unit/console-lifecycle.test.ts, tests/integration/documents-link.test.ts, tests/e2e/documents-link-boundaries.test.ts.

- **Harm removed.** Whoever sits at a removed computer can read what an open page still shows. Seen on 27 December 2026 with invented conversations on the real server code: the list stayed readable for 27 seconds, and in a background tab it was still readable when the look ended after 85 seconds. The page then said that it could not check the browser right now, which is not what had happened.
- **Smallest change.** The open page asks a question the agent already answers, with the key the computer already has. No new address, no new right, nothing new is stored.
- **Left out on purpose.** Documents that are open in a tab of their own keep what they show until the next click; they are no part of this change. A computer that is switched off or offline cannot hear of its removal: what stood on its screen stays there until it is online again, and opens nothing.
- **Over-block and under-block.** Over-block and under-block: when an open page closes.
- **Failure.** No answer, an answer that cannot be read or “try again later” leaves the page as it is, and it asks again at the next turn. There is never more than one open question per page, the pace does not rise after a failure, and each question is one small request. If the browser cannot read its key, the page closes only if the linking page itself noted that this key is over.
- **Does the server wait?** Nobody waits. The page asks its own agent in the background, with a request that takes a few milliseconds, and only while it is signed in through a link.
- **Layer and authority.** The owner decides on the phone, as today. The page approves nothing and removes nothing; it only stops showing what its computer may no longer open. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page asks the machine that serves the address, as every request of a linked computer does. Another machine that does not know the computer answers so, and that closes nothing. Nothing is copied between machines.
- **External surfaces.** The console, the older dashboard and the maturation page, on a computer that signed in through a link. A page opened with the PIN asks nothing.
- **Rollback.** Reverting the commit brings back the slower end of an open page. Links, removals and sign-ins are not touched.
- LIVE: on with the installation

### Seen before

- **Measured with a real browser on the real server code, one try each, with invented conversations; from the removal until nothing could be read any more:** the list in front 26.9 seconds before and 5.9 now; one open conversation 3.5 seconds before and now; the list in a background tab still readable after 85 seconds before and gone after 56.3 now; a background tab brought to the front was empty 1.4 seconds later.
- **What is gone:** the titles, the message and half-typed text. The page says “This computer was removed. Link it again to continue.” and offers the phone and the PIN.
- **What closes nothing:** no answer, “try again later”, a machine that does not know the computer, and a refused signature. A page that was unlocked with the PIN since then is left alone.
- **The end of the 30 days is not a removal:** the page closes too, with the words for a link that is no longer there.
- **Found while building and repaired before the first test run:** the maturation page would have loaded itself again and again, because the ended sign-in was still stored. It now signs out in place.
- **Limit:** a page in front asks every ten seconds and a background tab once a minute, so the content goes at the first question the agent answers after the removal, not in the same instant. While the agent does not answer, or another machine answers that does not know the computer, the page keeps what it had loaded, and cannot load anything new. Access itself ends at once, as before.
- **Limit:** the older dashboard goes to the page with the code, which still says that the computer is no longer linked.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named four points; all are answered here.

- **A timer without a brake.** The page asks at a fixed, slow pace and never faster after a failure. It has at most one open question at a time, a hidden page asks once a minute, and the asking ends with the page or with the sign-in. The record says so now.
- **Ten seconds and one minute.** They are choices, not measured limits: ten seconds is short enough for somebody who just removed a computer and watches it, and one minute is the pace to which a browser slows a hidden tab anyway. Both cost one small request. A page that is brought to the front asks at once.
- **A pace is not a promise.** The first version of this record read as if the content were always gone within ten seconds. It is gone at the first question the agent answers after the removal. The record says this now, and names the cases in which no answer comes.
- **Content that stays while nobody answers.** That is the limit from before this change, made shorter and not removed. Emptying a page on every missing answer would throw away typed text and a working page at each short break of the network or restart of the agent. Nothing new can be loaded with a removed computer in that time.

### Framework generality

An owner can remove a linked computer from the phone. Its access ends at once. A dashboard page that was still open there went on showing what it had loaded.
