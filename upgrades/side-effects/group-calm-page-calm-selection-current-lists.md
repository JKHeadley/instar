# Side-Effects Review — Group: a page that does not stall, a selection that only selects, and current job lists

**Version / slug:** `group-calm-page-calm-selection-current-lists`

**Change class:** correction — corrects: observed: on 24 December 2026 the usage page held the server for 7.9 seconds in two hours, because it read all 239,000 kept samples to show the 1,567 of one hour; on the same day a comment opened by itself a third of a second after text of a document was selected inside the iPhone and the Mac app, so the text could not be copied; and one server had not been able to read the job lists of two other machines since 8 December — surface: the Resource Usage page, every document read inside the iPhone or Mac app, and the job coverage view an agent reads after a takeover

1. **Harm, one per member:** (1) On 24 December 2026 the page that shows processor and memory use read 239,170 samples of a week to show the 1,567 of one hour; it held the server for 7.9 seconds in two hours. (2) Inside the iPhone and Mac apps a comment opened by itself 350 milliseconds after text was selected, so a passage could not be copied; seen on 24 December 2026 in the released versions 148 and 153. (3) Since 8 December 2026 one server could not read the job lists of two other machines, 1,558 and 1,524 failed reads in a row; a takeover was compared with lists that were 16 and 25 days old.
2. **Smallest change:** one query uses the list sorted by time; the page shows its own Comment button in the apps too and sends the selection only when it is tapped; and the read of the job list joins the signed reads between machines, which send no token.
3. **Left out:** the other queries of the usage record; any change in the apps; a shared token, the transfer of job files and the other reads that still send a token. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The numbers on the page stay the same | group-calm-page-calm-selection-current-lists.md | upgrades/side-effects/calm-page-calm-selection-current-lists.eli16.md |
| A comment opens only on the tap | group-calm-page-calm-selection-current-lists.md | upgrades/side-effects/calm-page-calm-selection-current-lists.eli16.md |
| No token is sent, and only machines of the same agent may read | group-calm-page-calm-selection-current-lists.md | upgrades/side-effects/calm-page-calm-selection-current-lists.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** three small repairs without a shared file; one test run serves them. Each can be undone alone.
- **What was tested, and what not:** no separate test run of this group was made before the pull request (no screen), because it is small and its members share no file. For it stand the members' own runs named under Tests, each read by a non-author, and, on the exact joined tree, the types and the tests that touch the changed files. The full test run decides before the landing.
- **Interactions between the members:** none. A database query, the script of the document page and a read between machines are three separate paths.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** a machine that does not know the signed read yet refuses it until it updates, also where a shared token worked before. Its last good list stays and is marked `unauthorized`.
2. **Under-block:** none found. The path, the question and the asking machine are checked before the list is read.
3. **Level of abstraction:** the list sorted by time, the Comment button and the list of signed reads all exist; each change uses what is there.
4. **Signal vs authority:** no new authority. A job list of another machine is evidence, never a permission to run or install a job. See docs/signal-vs-authority.md.
5. **Interactions:** the comment editor stays the native one of each app, and the message to the app is the one the released versions already read.
6. **External surfaces:** the Comment button appears in documents inside the apps. The usage page shows the same numbers. No route is added.
7. **Multi-machine posture:** the read of job lists works for a pair of machines once both are updated. The usage record and a selection belong to one machine or device.
8. **Rollback cost:** revert the commit, or one member's files. No data has to be repaired.

## What a machine can now read signed

Exactly `GET /jobs/coverage-snapshot` with one `nonce` of 64 characters, and nothing else. It holds the short name, the schedule and the state of each job, no instruction, command or path. Only an active machine of the same agent gets it, proven by its signature. The same machines may already read `GET /jobs` signed, which holds more. A test names ten paths about jobs that stay closed.

## Framework generality

None of the three has a branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no controller, timer, retry or job is added. An action that started by itself now waits for a tap; the pace of the existing read of job lists is unchanged.

## Tests

- Usage page: without the repair exactly one of 15 cases fails; with it all 61 cases of 9 files pass, none skipped.
- Selection: without the repair exactly two of 3 cases fail; with it all 172 cases of 11 files pass, none skipped.
- Job lists: without the repair exactly nine of 183 cases fail; with it all 369 cases of 18 files pass, none skipped.

## 6b. Operator-surface quality

The primary action is the button "Comment"; it appears only when text is selected and is the only button there. No raw values are shown. Nothing on it is destructive. At 390 by 844 it stands above the selected words, clear of the system menu for copying.

## 6c. Delight the user

Before, a reader inside the app who selected three words lost the page under a comment editor nobody had asked for. Now the words stay selected, the text stays readable, and one green button beside them says what it does.

1. Clear visual hierarchy: the button is the only coloured thing on the page while words are selected.
2. One obvious next action: "Comment" is written in full, 42 points high; whoever wants to copy ignores it.
3. Calm spacing and type: it floats 64 points above the selection on a touch screen, so it does not lie on the selected words or on the copy menu. Near the top of a page it covers a word of the line "Discussed in:" as long as something is selected, the same as in the browser today.
4. No internal ids or raw formatting: the button is one word.
5. Polish matched across surfaces: browser, iPhone and Mac now show the same button. The comment editor stays the native one in each app. Both apps were looked at in their released versions.

The pictures show the page as an app shows it, at 390 by 844, touch, twice the pixels, with an invented document. In the first one the page had already told the app to open its editor, although nothing was tapped; the editor itself belongs to the app and is not part of the page.

- Before: docs/verification/document-selection-in-apps/selecting-before.png
- After: docs/verification/document-selection-in-apps/selecting-after.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** on 16 December 2026 the views over all machines moved to signed reads; the read of job lists was not on that list. The Comment button exists in the browser.
- **Differs:** each member closes the one place that was left.

## Constitution check

Checked once for each change on 24 December 2026. Usage page: two possible findings (proof on the slow query, proof on the live page). Selection: one (proof in the real apps), answered by a look at both released apps before the seal. Job lists: 112 standards, one (the fixed length of the nonce, which the route already requires). Every one is answered in the member's record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in. It looked at both pictures of the member again in the sealed commit, docs/verification/document-selection-in-apps/selecting-before.png and docs/verification/document-selection-in-apps/selecting-after.png.

## Member: The usage page reads only its hour

- **Harm:** the page that shows how much processor and memory an agent uses asks for the last hour. To answer, the database walked through every sample of the last week. On 24 December 2026 that was 239,170 samples for an hour of 1,567. When they had to come from the disk, the server stood still: the hourly summary of freezes named this page 7 times with 4.0 s and 4 times with 3.9 s, the longest single call 1.3 s.
- **Smallest change:** one sign in the query keeps the database from walking along the list sorted by session, so it takes the list sorted by time and reads only the hour.
- **Left out on purpose:** the other queries of this record, the number of samples kept, and the page itself.

### Summary of the change

One query uses the other of two existing lists. Tier 1, one runtime file.

### Decision-point inventory

None. The page shows numbers; nothing decides from this query.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

Not applicable.

### 3. Level-of-abstraction fit

Simplest sound route: the right list exists. A new list would cost space and time at every sample, and gathering statistics for the database would leave the choice to chance.

### Framework generality

The change is framework-agnostic: it is one database query, with no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

Signal only, without authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The clean-up of old samples and the recording use other statements and are unchanged.

### 6. External surfaces

The Resource Usage page and its route. Same numbers, same form, sooner.

### 7. Multi-machine posture

Machine-local on purpose, as before: each machine records the use of its own processor and memory. machine-local-justification: hardware-bound-resource.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Opening the usage page no longer reads a week to show an hour.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added; the test holds the reading to the window asked for.

### Evidence pointers

tests/unit/ResourceLedger.test.ts

### Seen before

- **Searched:** landed and open changes on the resource record, its page and the freeze list.
- **Found:** both lists (by time and by session and time) exist since the record was made. No earlier repair of this query.
- **Differs:** nothing is added to the database; it is told which of its two lists to use.

### Constitution check

One run, completed, two possible findings.

- **Bug-Fix Evidence Bar.** The finding asks for the slow query to be reproduced. It was, on the real record of the machine that freezes, read-only and with the library the server uses: the old query walks through all 239,170 entries, the new one searches the 1,567 of the hour, 5 ms against 0.3 ms with everything in memory, same rows. The new test asks the database for its way and fails without the change.
- **Live-User-Channel Proof Before Done.** Right: the paper said that no surface is touched, and the page is one. This is corrected. The state before is measured on the running server (0.32 and 0.41 seconds); the same request is timed after the install, and only then is the repair called done.

### Second-pass review

**Reviewer:** Ladder Operations, not the author (message 433caef1, code reading of head e72654f7 with its callers on 24 December 2026).

Verdict: PASS. One sign in one query, and the plan is held by a test on the real query. The slower question over the whole week is named, and no page asks it.

Tier 1. Runtime file: src/monitoring/ResourceLedger.ts, one sign in one query. Test file: tests/unit/ResourceLedger.test.ts.

- **Harm removed.** The page that shows how much processor and memory an agent uses asks for the last hour. To answer, the database walked through every sample of the last week. On 24 December 2026 that was 239,170 samples for an hour of 1,567. When they had to come from the disk, the server stood still: the hourly summary of freezes named this page 7 times with 4.0 s and 4 times with 3.9 s, the longest single call 1.3 s.
- **Smallest change.** One sign in the query keeps the database from walking along the list sorted by session, so it takes the list sorted by time and reads only the hour.
- **Left out on purpose.** The other queries of this record, the number of samples kept, and the page itself.
- **Same answer.** Compared read-only on the real record of the machine that freezes, with the database library the server uses: the same 36 rows for one hour.
- **Time, measured there with everything in memory.** One hour: 5 ms before, 0.3 ms after. 24 hours: 50 ms before, 11 ms after. This is the smaller part; the freezes come from the disk, and now a hundredth of the entries is read.
- **One case gets slower.** This is the point to look at. A question over the whole kept week takes about 530 ms instead of 320 ms, because each sample is looked up singly. The page and the instructions for agents ask for one hour; the route allows a longer window by a parameter.
- **The order of rows** is as before by the newest sample. Rows with exactly the same newest time can change places; they never had a promised order.
- **The sign before the name** (`+source`) is the documented way of SQLite to keep a column from choosing the list. It changes no value: the column is text and stays text.
- **Multi-machine posture.** Machine-local on purpose, as before: each machine records the use of its own processor and memory. machine-local-justification: hardware-bound-resource.
- **External surfaces.** The Resource Usage page and its route `GET /resources/summary`. Numbers and form stay; only the time changes. Before, on the running server, two requests took 0.32 and 0.41 seconds. The same measurement is repeated after the install and reported.
- **Rollback.** Revert the commit. No migration; the database file is not changed.

### Seen before

- **Searched:** landed and open changes on the resource record, its page and the freeze list.
- **Found:** both lists (by time and by session and time) exist since the record was made. No earlier repair of this query.
- **Differs:** nothing is added to the database; it is told which of its two lists to use.

### Constitution check

One run, completed, two possible findings.

- **Bug-Fix Evidence Bar.** The finding asks for the slow query to be reproduced. It was, on the real record of the machine that freezes, read-only and with the library the server uses: the old query walks through all 239,170 entries, the new one searches the 1,567 of the hour, 5 ms against 0.3 ms with everything in memory, same rows. The new test asks the database for its way and fails without the change.
- **Live-User-Channel Proof Before Done.** Right: the paper said that no surface is touched, and the page is one. This is corrected. The state before is measured on the running server (0.32 and 0.41 seconds); the same request is timed after the install, and only then is the repair called done.

### Framework generality

The change is framework-agnostic: it is one database query, with no branch on claude-code, codex-cli or gemini-cli.

## Member: Selecting in a document only selects

- **Harm:** inside the iPhone and Mac apps, selecting text in a document opened the comment editor by itself, 350 milliseconds after the selection. A passage could not be copied, and every correction of the selection was at risk of opening it again. In a browser the same page shows a Comment button and waits for the tap. The Apple app session reported it on 24 December 2026 from the released versions, iPhone 148 and Mac 153; the owner has asked that approving, selecting and full screen work on the same document.
- **Smallest change:** the page shows its own Comment button in the apps too, and sends the selection to the app when that button is tapped, not before.
- **Left out on purpose:** any change in the apps, a new message between page and app, and the comment box itself, which stays the native one of the app.

### Summary of the change

Inside the apps the document page waits for a tap on Comment before it tells the app about a selection. Tier 1, one page file.

### Decision-point inventory

None. The reader decides by the tap; before, a timer decided for the reader.

### 1. Over-block

A comment now needs one tap more inside the apps. That tap is the wish to comment.

### 2. Under-block

Not applicable.

### 3. Level-of-abstraction fit

Simplest sound route: the page has the button already and the apps have the editor already. A button of the apps' own would need new versions in the store and would leave the installed ones broken.

### Framework generality

The change is framework-agnostic: it is a web page, with no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

Signal only, without authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Approving a document, opening a thread by a tap on marked words, and reloading after a comment use other messages and are unchanged.

### 6. External surfaces

The document page inside the iPhone and Mac apps: the Comment button appears there. The message to the app keeps its form.

### 6b. Operator-surface quality

The primary action is the button "Comment"; it appears only when text is selected and is the only button there. No raw values are shown. Nothing on it is destructive. At 390 by 844 it stands above the selected words, clear of the system menu for copying.

### 6c. Delight the user

Before, a reader inside the app who selected three words lost the page under a comment editor nobody had asked for. Now the words stay selected, the text stays readable, and one green button beside them says what it does.

1. Clear visual hierarchy: the button is the only coloured thing on the page while words are selected.
2. One obvious next action: "Comment" is written in full, 42 points high; whoever wants to copy ignores it.
3. Calm spacing and type: it floats 64 points above the selection on a touch screen, so it does not lie on the selected words or on the copy menu. Near the top of a page it covers a word of the line "Discussed in:" as long as something is selected, the same as in the browser today.
4. No internal ids or raw formatting: the button is one word.
5. Polish matched across surfaces: browser, iPhone and Mac now show the same button. The comment editor stays the native one in each app. Both apps are looked at in their released versions.

The hint "Select text to comment." is shown only in a browser, as before; it fits there.

The pictures show the page as an app shows it, with the message channel to the app present, at 390 by 844, touch, twice the pixels, with an invented document. In the first one the page had already told the app to open its editor, although nothing was tapped; the editor itself belongs to the app and is not part of the page.

- Before: docs/verification/document-selection-in-apps/selecting-before.png
- After: docs/verification/document-selection-in-apps/selecting-after.png

### 7. Multi-machine posture

Nothing is stored and no machine is asked. machine-local-justification: hardware-bound-resource, a selection lives on the screen of one device.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Selecting selects, and Comment comments, in the apps as in the browser.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added; an action that started by itself now waits for the reader.

### Evidence pointers

tests/unit/doc-page-app-selection.test.ts

### Seen before

- **Searched:** the history of the document page, its specification, the answers given to the app session, and open work on the page.
- **Found:** the first version of the page sent the selection by itself on purpose, because the app should show its own sheet; nobody expected that sheet to be the full editor. The specification wants a floating Comment button after selecting, on a phone too.
- **Differs:** the button that the specification describes now also appears where the page is shown inside an app.

### Constitution check

One run, completed, one possible finding.

- **Live-User-Channel Proof Before Done.** Right, and it is the condition for this change: a unit test cannot show where the button stands beside the system's copy menu. The page is looked at in both released apps, iPhone 148 and Mac 153, with the test owner, before the seal: select, copy, tap Comment, cancel and tap again. The result is named in the second-pass review. It is called done for the owner only after the installation, seen once more in the app on the installed version.

### Second-pass review

**Reviewer:** Ladder Operations, not the author (messages a599f552 for the code of head c519d399 and f0012a5b for the pictures, 24 December 2026).

Verdict: PASS. In the app the button appears for everyone who may comment, and not on an older version of a document. The message has the same four fields as before. The box of the browser never opens in the app, and the key C stays off there. Nothing is left of the held-back repeat.

Pictures, both looked at in 390 by 844: selecting-before.png shows the words selected and no button; selecting-after.png shows the same selection with the button "Comment" above it, readable and on the screen, the words still selected.

**Second reader:** the Apple app session, not the author (message 9cbf15d3). In the released Mac app 153, with this page and a test owner: selecting opens nothing, Copy copies 29 characters, a tap on Comment opens the editor once with the right quote, and after Cancel the same words can be commented again, once.
In the released iPhone app 148 (message 8f3e8013), also in full screen: Copy returns the selected word, a tap on Comment clears the menu of iOS and opens one correct editor, again after Cancel and a new selection. No fault through this change in either app.

Tier 1. Runtime file: dashboard/docs/doc-page.js. One sentence each in docs/specs/instar-document-viewer.md and its overview says when the message comes. Test file: tests/unit/doc-page-app-selection.test.ts.

- **Harm removed.** Inside the iPhone and Mac apps, selecting text in a document opened the comment editor by itself, 350 milliseconds after the selection. A passage could not be copied, and every correction of the selection was at risk of opening it again. In a browser the same page shows a Comment button and waits for the tap. The Apple app session reported it on 24 December 2026 from the released versions, iPhone 148 and Mac 153; the owner has asked that approving, selecting and full screen work on the same document.
- **Smallest change.** The page shows its own Comment button in the apps too, and sends the selection to the app when that button is tapped, not before.
- **Left out on purpose.** Any change in the apps, a new message between page and app, and the comment box itself, which stays the native one of the app.
- **Installed apps keep working.** This is the point to look at. The message is the one the released apps read today: type, docId, start and end, nothing more and nothing less. Both open their editor as soon as it comes, which now is the tap.
- **The same words twice.** Before, the page held back a second message for the same words. Now a tap is a wish: whoever cancels, selects the same words again and taps Comment gets the editor again.
- **One tap, one message.** The button goes away with the tap, so a double tap sends one message.
- **Who may not comment** sees no button and nothing is sent, as before. An older version of a document shows no button either.
- **Not repaired by this.** The owner wants approving, selecting and full screen to work on the same document. This change repairs selecting. In the released Mac app 153 Enter Full Screen leaves the sheet as it is; the Apple app session owns that and plans it with the handing over of a decision for version 155. On a device that cannot give a decision the page says "Update the Instar app to decide here", which is misleading; its wording is a change of its own. In iPhone 148 a tap on Approve reached the app; the decision itself was not proven, because the test owner is no paired approver.
- **If the app does not answer,** the page says "The app did not answer. Open the document again.", the sentence it already uses for a decision.
- **In a browser** nothing changes: same button, same delay of 200 milliseconds, same box, same key C.
- **The text a screen reader speaks** for the button names the key C only in a browser, because the key does nothing in the apps.
- **Multi-machine posture.** Nothing is stored and no machine is asked. machine-local-justification: hardware-bound-resource, a selection lives on the screen of one device.
- **External surfaces.** The document page inside the iPhone and Mac apps. Looked at in both released apps before the seal; see the second-pass review.
- **Rollback.** Revert the commit. No migration or state repair; the apps need nothing.

### Seen before

- **Searched:** the history of the document page, its specification, the answers given to the app session, and open work on the page.
- **Found:** the first version of the page sent the selection by itself on purpose, because the app should show its own sheet; nobody expected that sheet to be the full editor. The specification wants a floating Comment button after selecting, on a phone too.
- **Differs:** the button that the specification describes now also appears where the page is shown inside an app.

### Constitution check

One run, completed, one possible finding.

- **Live-User-Channel Proof Before Done.** Right, and it is the condition for this change: a unit test cannot show where the button stands beside the system's copy menu. The page is looked at in both released apps, iPhone 148 and Mac 153, with the test owner, before the seal: select, copy, tap Comment, cancel and tap again. The result is named in the second-pass review. It is called done for the owner only after the installation, seen once more in the app on the installed version.

### Framework generality

The change is framework-agnostic: it is a web page, with no branch on claude-code, codex-cli or gemini-cli.

## Member: Job lists of other machines are read signed

- **Harm:** so that no scheduled job is lost when another machine takes over, each machine keeps the job list of every other one. Since 8 December 2026 one server could not read two of them: 1,558 and 1,524 failed reads in a row by 24 December, of which 1,357 and 1,339 were refused with 403 and the rest were connection errors. A third list was not read for four days, because its address may not be sent a token. The view compared with lists that were 16 and 25 days old and showed 34 differences, all from old lists.
- **Smallest change:** this one read joins the list of signed reads between machines, which send no token; and the check of the address, which protects the token, is skipped when none is sent.
- **Left out on purpose:** a shared token, the transfer of job files (still by token, switched off), the other reads that still send a token, and a repair of a machine that is too old for signed reads: it says so and recovers with its update.

### Summary of the change

One read moves from the token to the signed mesh. Tier 1, two runtime files. Each machine of an agent has its own API token; that is intended. Until 8 December the machines happened to share one. When the tokens were replaced that night, the machines refused this read one after another, within 20 minutes. On 16 December the pool views were moved to signed reads for this reason; this read was not on that list.

### Decision-point inventory

One: may this path be read signed. It is answered by a fixed list that both sides check.

### What a machine can now read

- **Path:** `GET /jobs/coverage-snapshot`, exactly.
- **Parameters:** `nonce`, exactly 64 characters 0-9 and a-f, once, and nothing else. Any other query is refused on both sides and never sent with a token instead.
- **Fields:** `version`, `machineId`, `generation`, `complete`, `nonce`, `signature`, and for each job `slug`, `schedule`, `enabled`, and where set `machines`, `catchUpPolicy`, `dependencyCount` (a number, no paths), `portable`. No instruction, command, gate, path or setting.
- **Who:** a machine of the same agent that is active in the registry, proven by its signature. Nobody else.
- **Why it was already entitled:** the route was made for exactly these machines, and they read it until 8 December. The same machines may already read `GET /jobs` signed, which holds all of these job facts and also the instructions of the jobs.
- **Nothing that acts:** the signed read is a GET of a path on the list. Job files, approvals, starting, switching on or off and history stay outside; a test names ten such paths. The answering machine writes one thing, as before: the counter of its own list when that list changed.

### 1. Over-block

A machine without this entry refuses the read until it updates, also where a shared token worked before. Its last good list stays.

### 2. Under-block

None found. The path, the query and the asking machine are checked before anything is read.

### 3. Level-of-abstraction fit

Simplest sound route: the list of signed reads exists for this case. Giving all machines one token again would undo a separation that is intended.

### Framework generality

The change is framework-agnostic: it is a read between machines and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

A list of another machine is evidence, never a permission to run or install a job. That does not change. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The mark "refuses calls" of a machine is no longer set or cleared by this read; another read with a token does so every five minutes. The alert about job coverage gets shorter when the lists are current.

### 6. External surfaces

None beyond the read above.

### 7. Multi-machine posture

This is a change for several machines. Each keeps its own copy of the lists of the others, as before. While versions differ, a machine without this entry answers "not allowed": its last good list stays, marked `unauthorized`, until it updates. That also holds for a pair that shares a token today and reads by token: it pauses until both are updated.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

After a takeover the comparison of jobs rests on lists that are minutes old, and where not, the reason is named.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; the pace of the existing poll and its pause after failures are unchanged.

### Evidence pointers

tests/unit/lease-job-coverage.test.ts, tests/unit/pool-route-get.test.ts, tests/integration/lease-job-coverage-routes.test.ts

### Seen before

- **Searched:** landed and open changes about job coverage, 403 between machines and signed reads.
- **Found:** #4737 introduced the signed reads, #5080 moved twelve more views. Neither names this read. The first report of today was a warning about a missing header on this path; the header is not the cause.
- **Differs:** one more path on the same list, with the same checks.

### Constitution check

One run, completed, one possible finding.

- **Judgment Within Floors.** The finding asks why the nonce must have exactly 64 characters. It is not a limit of our choosing here: the only caller makes 32 random bytes, which are 64 such characters, and the route itself has refused every other form with 400 since it was built. The list of signed reads repeats the form its caller sends, as for every other path on it. Another length would be refused by the route anyway.

### Second-pass review

**Reviewer:** Ladder Operations, not the author (message 2a7793dc, code reading of head ac0caf32 with the signed read, the monitor and the job transfer on 24 December 2026).

Verdict: PASS. The entry on the list is exact: a nonce of 64 hexadecimal signs, nothing else, and no route beside it under /jobs. The check of the address is left out only when the read goes signed and sends no token. The job transfer behind it does send a token; it has its own address check and is switched off here. The new word unauthorized keeps the last good list.

**Second reader:** Identity and Security Levels, not the author (the path and the fields). Verdict: PASS. No information or action opens up beyond the signed read of /jobs that exists already.

Tier 1. Runtime files: src/core/poolRouteGet.ts (one entry) and src/core/JobCoverageMonitor.ts. Also docs/specs/lease-job-coverage-and-catchup.md. Test files: tests/unit/lease-job-coverage.test.ts, tests/unit/pool-route-get.test.ts, tests/integration/lease-job-coverage-routes.test.ts.

- **Harm removed.** So that no scheduled job is lost when another machine takes over, each machine keeps the job list of every other one. Since 8 December 2026 one server could not read two of them: 1,558 and 1,524 failed reads in a row by 24 December, of which 1,357 and 1,339 were refused with 403 and the rest were connection errors. A third list was not read for four days, because its address may not be sent a token. The view compared with lists that were 16 and 25 days old and showed 34 differences, all from old lists.
- **Cause.** Each machine of an agent has its own API token; that is intended. Until 8 December the machines happened to share one. When the tokens were replaced that night, the machines refused this read one after another, within 20 minutes. On 16 December the pool views were moved to signed reads for this reason; this read was not on that list.
- **Smallest change.** This one read joins the list of signed reads between machines, which send no token; and the check of the address, which protects the token, is skipped when none is sent.
- **Left out on purpose.** A shared token, the transfer of job files (still by token, switched off), the other reads that still send a token, and a repair of a machine that is too old for signed reads: it says so and recovers with its update.

### What a machine can now read

- **Path:** `GET /jobs/coverage-snapshot`, exactly.
- **Parameters:** `nonce`, exactly 64 characters 0-9 and a-f, once, and nothing else. Any other query is refused on both sides and never sent with a token instead.
- **Fields:** `version`, `machineId`, `generation`, `complete`, `nonce`, `signature`, and for each job `slug`, `schedule`, `enabled`, and where set `machines`, `catchUpPolicy`, `dependencyCount` (a number, no paths), `portable`. No instruction, command, gate, path or setting.
- **Who:** a machine of the same agent that is active in the registry, proven by its signature. Nobody else.
- **Why it was already entitled:** the route was made for exactly these machines, and they read it until 8 December. The same machines may already read `GET /jobs` signed, which holds all of these job facts and also the instructions of the jobs.
- **Nothing that acts:** the signed read is a GET of a path on the list. Job files, approvals, starting, switching on or off and history stay outside; a test names ten such paths. The answering machine writes one thing, as before: the counter of its own list when that list changed.

### Effects

- **Signature and redaction.** The answering side removes its own token and PIN from every string of the answer. The signature covers every field, so a removal inside it would make the list invalid. The list holds names, times and checksums, not secrets. The real list of 211 jobs passed unchanged. If a PIN stood in one by chance, the list would be refused and named `invalid-signed-snapshot`, never taken altered. A test holds this.
- **An older machine.** See the posture below. It is not asked by token instead: that is the rule of the signed reads.
- **The address check.** It stays for every read that sends a token. The signed read sends none, so a machine with a plain address can be reached too.
- **A side effect to look at.** A refused token also marks a machine as "refuses calls", and placement of work skips it. This read no longer gives that mark, nor takes it away. The exchange of hidden health problems still sends a token to every machine each five minutes and keeps the mark current.
- **The list may stay old for another reason.** The older of the two lists was already 9 days old when the refusals began: this machine then reported a list that was incomplete or had a lower number than the stored one. If that is still so, the view now shows that reason instead of 403.
- **Transfer of job files.** It follows a read list only for jobs marked as portable and only when switched on. Its own request still needs the token and its own address check.
- **Multi-machine posture.** This is a change for several machines. Each keeps its own copy of the lists of the others, as before. While versions differ, a machine without this entry answers "not allowed": its last good list stays, marked `unauthorized`, until it updates. That also holds for a pair that shares a token today and reads by token: it pauses until both are updated.
- **External surfaces.** None beyond the read above.
- **One notice may come.** Once both machines have the update, a takeover is compared with a fresh list for the first time since 8 December, so a notice about missing jobs may appear once. That is the purpose of the list.
- **Rollback.** Revert the commit. No migration or state repair. The lists stay as they are.

### Seen before

- **Searched:** landed and open changes about job coverage, 403 between machines and signed reads.
- **Found:** #4737 introduced the signed reads, #5080 moved twelve more views. Neither names this read. The first report of today was a warning about a missing header on this path; the header is not the cause.
- **Differs:** one more path on the same list, with the same checks.

### Constitution check

One run, completed, one possible finding.

- **Judgment Within Floors.** The finding asks why the nonce must have exactly 64 characters. It is not a limit of our choosing here: the only caller makes 32 random bytes, which are 64 such characters, and the route itself has refused every other form with 400 since it was built. The list of signed reads repeats the form its caller sends, as for every other path on it. Another length would be refused by the route anyway.

### Framework generality

The change is framework-agnostic: it is a read between machines and has no branch on claude-code, codex-cli or gemini-cli.
