# Side-Effects Review — Group: photos stand side by side, older chats stay in the list, one docs line

**Version / slug:** `group-photos-side-by-side-and-older-chats-stay`

**Change class:** capability — ladder: not applicable: the page shows pictures it already has, one repair, and two docs pages

1. **Harm, one per member:** (1) Several photos in one message stood one after another at full size. Whoever wanted to see the third one had to scroll past the first two. An opened picture could not be enlarged, and on a computer its lower end was cut off. (2) A default job added on 29 December 2026 had no line in the docs. The docs check therefore failed on the main branch and for every change after it: 84 % of the jobs were described, and the limit is 85 %. A reader did not learn that the job exists. (3) The list of chats is put together from several computers. When one of them gave no answer in time, its chats were missing from every page after the first one and from every long read. Older chats disappeared for a moment and came back with the next read.
2. **Smallest change:** (1) One small file holds the picture view and uses the sheet the page already has. Two lines of the chat page and a few lines of style do the rest. LIVE: on with the installation. (2) One line in the table of default jobs and one sentence on the page about more than one account. LIVE: on with its landing; the page is read on the docs site. (3) Only when a computer gives no answer after the same wait as before do its last known chats stand in. The computer stays named as not answered, and the read stays marked as incomplete. LIVE: on with the installation.
3. **Left out:** (1) No swiping from one photo to the next, no change to sending or saving pictures, and nothing in the phone app. (2) The job itself, the limit of the docs check, and the other jobs that have only a short mention. (3) The first page still does not wait for a silent computer. No new waiting time, no new question to another computer, nothing on the disk, and no change in the app or on the web page.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Several photos stand side by side and a picture can be enlarged | group-photos-side-by-side-and-older-chats-stay.md | upgrades/side-effects/photos-side-by-side-and-older-chats-stay.eli16.md |
| The daily usage forecast stands in the list of default jobs | group-photos-side-by-side-and-older-chats-stay.md | upgrades/side-effects/photos-side-by-side-and-older-chats-stay.eli16.md |
| Older chats stay in the list when one computer answers late | group-photos-side-by-side-and-older-chats-stay.md | upgrades/side-effects/photos-side-by-side-and-older-chats-stay.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all three are small, share no file and are the same on the release this group stands on, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the photos a revert does. For the docs line a revert does. For the later pages a revert does.

## Side-effects questions

1. **Over-block:** In the row a tall or a wide photo is cut to a square, so its edges are missing until it is opened. The docs line refuses nothing. The later pages refuse nothing.
2. **Under-block:** Nothing more is shown than before. The same people see the same pictures, only arranged in another way. The limit of the docs check stays where it was. After a restart, and for a reader who has not read the list before, nothing is remembered yet. A chat that changed on the silent computer meanwhile shows its older state until that computer answers.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The page only shows pictures the person can open already. The docs line gives no authority. A remembered row passes the same checks for its reader as a fresh one, at every read; a refusal drops it at once. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The page uses the small previews it already has and the sheet all pages share. Only the docs check and its weekly report read the two pages. The mark for an incomplete list stays, so nothing that needs the whole list acts on remembered rows.
6. **External surfaces:** The messages of a conversation in the dashboard, and the sheet that opens a picture; One line in the table of the docs page on default jobs, and one sentence on the page about more than one account; The answer of the list may hold older rows of a computer that did not answer, on later pages and in long reads too.
7. **Multi-machine posture:** The page shows the pictures of the open conversation; which computer keeps them does not matter. The docs are the same on every computer. The computer that is asked keeps the last known rows of each other one for itself; with one computer nothing changes.
8. **Rollback cost:** revert the commit, or one member's files. A revert brings back the long line of photos; no message changes. After a revert the docs check fails again. A revert brings the gap back; nothing was stored.

## Framework generality

The page shows the pictures of a conversation, whichever program answers in it. The docs line names no agent program. The list holds chats, whichever program answers in them.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The photos: without the repair but with the new test, joined with main, on the Mac mini on 29 December 2026: 119 of 120 cases of the test file pass and exactly one fails. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52649162437) on 29 December 2026: all 1204 cases of the 35 named files pass (1131 unit, 62 integration, 11 end to end), none skipped.
- The docs line: no failing test run by plan: no test names this job. The docs check of the repository itself is the proof: it ends with an error at 84 % without the line and passes at 86 % with the change, run on an extracted copy of the base. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52650143802) on 29 December 2026: all 625 cases of the 23 named files pass (597 unit, 17 integration, 11 end to end), none skipped.
- The later pages: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 96 of 109 cases of the three test files pass and exactly thirteen fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52650143802) on 29 December 2026: all 956 cases of the 37 named files pass (524 unit, 417 integration, 15 end to end), none skipped.

## 6b. Operator-surface quality

The page Conversations. No screen of the program for the docs line. No new screen for the later pages.

## 6c. Delight the user

Three photos are seen at one look, and an older chat no longer vanishes while somebody scrolls.

The pictures come from a real browser with invented content.

Three photos and a file in one message, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/several-photos-stand-side-by-side/before-390.png
- After: upgrades/side-effects/shots/several-photos-stand-side-by-side/after-390.png
- Before: upgrades/side-effects/shots/several-photos-stand-side-by-side/before-1280.png
- After: upgrades/side-effects/shots/several-photos-stand-side-by-side/after-1280.png

One photo opened, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-before-390.png
- After: upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-after-390.png
- Before: upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-before-1280.png
- After: upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The photos add no loop or timer. The docs line adds no loop and no timer. The later pages add no loop, no timer and no new question to another computer.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** Several photos stood one after another at full size. One default job had no line in the docs. Only the first page kept the last known chats of a silent computer.

## Constitution check

Checked for each change by 29 December 2026 (one check for the photos; one check for the docs line; one check for the later pages), every run completed; every point is answered in the member's record: One completed check for the photos against 113 standards with two possible points, both answered in its record, One completed check for the docs line against 113 standards with two possible points, both about the limit of the docs check and answered in its record, One completed check for the later pages against 113 standards with two possible points, both answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/several-photos-stand-side-by-side/before-390.png, upgrades/side-effects/shots/several-photos-stand-side-by-side/after-390.png, upgrades/side-effects/shots/several-photos-stand-side-by-side/before-1280.png, upgrades/side-effects/shots/several-photos-stand-side-by-side/after-1280.png, upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-before-390.png, upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-after-390.png, upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-before-1280.png, upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-after-1280.png. Before, one photo fills the chat window at both widths and the next one is cut off below it. Now three photos stand two in a row, and the button "Download orchard-notes.txt" stands under them. An opened photo before had no buttons, and at 1280 points its lower end was missing. Now the whole photo is visible, with minus, 100%, plus and "Fit" below it. All photos and names are invented.

## Member: Several photos stand side by side and a picture can be enlarged

- **Harm:** several photos in one message stood one after another at full size, so three of them were longer than the chat window. An opened picture could not be enlarged, and on a computer its lower end was cut off.
- **Smallest change:** one small file holds the picture view, and it uses the sheet the page already has. Two lines of the chat page and a few lines of style do the rest.
- **Left out on purpose:** no swiping from one photo to the next, no change to sending or saving pictures, and nothing in the phone app.

### Summary of the change

chat-pictures.js builds the opened view on the existing sheet and handles fingers, mouse, wheel and keys. chats.js marks a message with more than one photo and opens pictures through the new view. console.css draws the row of two and the large view. screens.json names the new file.

### Decision-point inventory

When photos stand in a row (two or more in one message), and how far a picture can be enlarged (100 to 500 percent).

### 1. Over-block

In the row a tall or a wide photo is cut to a square, so its edges are missing until it is opened.

### 2. Under-block

Nothing more is shown than before. The same people see the same pictures, only arranged in another way.

### 3. Level-of-abstraction fit

Simplest sound route: the page already has the pictures and a sheet for them, so only their arrangement and the zoom were missing.

### Framework generality

No framework difference. The page shows the pictures of a conversation, whichever program answers in it.

### 4. Signal and authority

It gives no new authority. The page only shows pictures the person can open already. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It uses the small previews of the page and the sheet all pages share. Loading older messages, sending and searching stay as they are.

### 6. External surfaces

The messages of a conversation in the dashboard, and the sheet that opens a picture.

### 6b. Operator-surface quality

Several photos in one message of a conversation in the dashboard stand two in a row. A tap opens one of them large, with buttons to make it larger, smaller, or fit it again. Nothing is decided there. Agent proposes, operator approves: this change asks for no approval and touches none.

### 6c. Delight the user

A person who gets three photos sees all three at one look and opens the one that matters.

1. Clear visual hierarchy: the photos stand together, and other files of the message keep the full width.
2. One obvious next action: a tap on a photo opens it.
3. Calm spacing and type: the photos have the same size and the same small gap.
4. No internal ids or raw formatting: the opened photo shows its file name and the zoom in percent.
5. On a phone the opened photo fills the screen, and the buttons are large enough for a finger.

The pictures show invented photos and an invented conversation.

Three photos and a file in one message. Phone

- Before: upgrades/side-effects/shots/several-photos-stand-side-by-side/before-390.png

![Before: Three photos and a file in one message. Phone](shots/several-photos-stand-side-by-side/before-390.png)

- After: upgrades/side-effects/shots/several-photos-stand-side-by-side/after-390.png

![After: Three photos and a file in one message. Phone](shots/several-photos-stand-side-by-side/after-390.png)

Three photos and a file in one message. Computer

- Before: upgrades/side-effects/shots/several-photos-stand-side-by-side/before-1280.png

![Before: Three photos and a file in one message. Computer](shots/several-photos-stand-side-by-side/before-1280.png)

- After: upgrades/side-effects/shots/several-photos-stand-side-by-side/after-1280.png

![After: Three photos and a file in one message. Computer](shots/several-photos-stand-side-by-side/after-1280.png)

One photo opened. Phone

- Before: upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-before-390.png

![Before: One photo opened. Phone](shots/several-photos-stand-side-by-side/opened-before-390.png)

- After: upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-after-390.png

![After: One photo opened. Phone](shots/several-photos-stand-side-by-side/opened-after-390.png)

One photo opened. Computer

- Before: upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-before-1280.png

![Before: One photo opened. Computer](shots/several-photos-stand-side-by-side/opened-before-1280.png)

- After: upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-after-1280.png

![After: One photo opened. Computer](shots/several-photos-stand-side-by-side/opened-after-1280.png)

### 7. Multi-machine posture

The page shows the pictures of the conversation that is open. Which computer keeps them does not matter here, and the way they are fetched is unchanged.

### 8. Rollback cost

Reverting the commit brings back the long line of photos and the plain picture view. No message changes.

### Conclusion

Several photos are seen at one look, and the one that matters can be looked at closely. To be looked at after the installation: a message with several photos on the installed page, at the size of a phone and of a computer, opened, enlarged and closed again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored. The zoom is forgotten when the picture is closed.

### Evidence pointers

tests/unit/console-chats-page.test.ts. To be looked at after the installation: a message with several photos on the installed page, at the size of a phone and of a computer, opened, enlarged and closed again.

### Seen before

- **Several photos:** two in a row, cut to squares. The whole photo is one tap away.
- **Other files** in the same message keep their order and the full width.
- **One photo** alone looks as before.
- **Opened:** the whole photo is visible. Plus, minus and Fit change its size, between 100 and 500 percent.
- **By finger:** two fingers enlarge, one finger moves. **By mouse:** the wheel enlarges, dragging moves. **By keyboard:** plus, minus, zero and the arrow keys.
- **While it loads** the picture cannot be enlarged, so “Retry” stays where it is.
- **Closing** with Escape or the cross leads back to the photo that was opened.
- **Limit:** a tall or a wide photo loses its edges in the row. That is the design.
- **Limit:** the gestures were tried in a browser with invented touches, not on a real phone.
- **What the owner has to do:** nothing.

### Constitution check

One completed run on the record on 29 December 2026 at 16:16 Pacific, 113 standards, 2 possible points, both answered here:

- **100 to 500 percent are fixed (Judgment Within Floors):** right, these are two fixed numbers. They decide nothing about a message or a person. 100 percent is the whole picture, so smaller shows nothing more. At 500 percent a photo is seen in single dots on most screens. Nothing is refused: the picture stays open and simply does not grow further. Whoever needs more can save the picture as before.
- **The real page is looked at after the installation (Live-User-Channel Proof Before Done):** the real page code was run in a real browser at two sizes with invented photos, with fingers sent by the browser, wheel, trackpad and keys. A real finger on a real phone was not part of it, and the paper says so. The look at the installed page is in the list of looks with its owner, and nobody calls it done for a person before that.

### Second-pass review

**Reviewer:** App Performance and Codex Builder Two, not the author

**Verdict:** CODE PASS on 29 December 2026, read on 59eb9275a1dd4796ea2751fafef4a5f92e02d9e0 and carried over by App Performance to 469775fc4dcda87d1567c2dea979e87c14198034, which holds exactly the same own lines on the new base, compared by program.

1. Codex Builder Two asked for two repairs in an earlier form: the focus was lost when a zoom button switched itself off at its limit, and a picture could be enlarged while it was still loading. Both are repaired, and the case tries them.
2. App Performance ran the page in a real browser with invented photos: fingers, wheel, trackpad, keys, both limits, Escape and a slow picture. Nothing is fetched twice.
3. On the new base a neighbour changed the same page file, the search in all conversations. No line and no class name is shared.
4. Not tried: a real touch on a phone. This is a reading of the code and a look in a browser; the test runs are listed apart.
5. The pictures have a reviewer of their own: App Performance, who did not write the change. All eight were **opened by the reviewer** on 29 December 2026. Before, one photo filled the chat window; now three stand two in a row, with the file under them. Opened, the whole photo is visible with minus, 100%, plus and Fit; before, its lower end was cut off on a computer. All photos, names and messages in them are invented.
- Before: upgrades/side-effects/shots/several-photos-stand-side-by-side/before-390.png
- After: upgrades/side-effects/shots/several-photos-stand-side-by-side/after-390.png
- Before: upgrades/side-effects/shots/several-photos-stand-side-by-side/before-1280.png
- After: upgrades/side-effects/shots/several-photos-stand-side-by-side/after-1280.png
- Before: upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-before-390.png
- After: upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-after-390.png
- Before: upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-before-1280.png
- After: upgrades/side-effects/shots/several-photos-stand-side-by-side/opened-after-1280.png

Tier 1. Runtime file: dashboard/console/chat-pictures.js, dashboard/console/chats.js, dashboard/console/console.css, docs/design/screens.json. Test file: tests/unit/console-chats-page.test.ts.

- **Harm removed.** Several photos in one message stood one after another at full size, so three of them were longer than the chat window. An opened picture could not be enlarged, and on a computer its lower end was cut off.
- **Smallest change.** One small file holds the picture view, and it uses the sheet the page already has. Two lines of the chat page and a few lines of style do the rest.
- **Left out on purpose.** No swiping from one photo to the next, no change to sending or saving pictures, and nothing in the phone app.
- **Over-block and under-block.** Over-block and under-block: what the page shows and what it leaves out.
- **Failure.** If a picture cannot be loaded, its button “Retry” stays, in the row as in the opened view.
- **Does the server wait?** Nobody waits longer. The row uses the small previews that are fetched already, and the full picture is fetched only when it is opened.
- **Layer and authority.** It gives no new authority. The page only shows pictures the person can open already. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page shows the pictures of the conversation that is open. Which computer keeps them does not matter here, and the way they are fetched is unchanged.
- **External surfaces.** The messages of a conversation in the dashboard, and the sheet that opens a picture.
- **Rollback.** Reverting the commit brings back the long line of photos and the plain picture view. No message changes.
- LIVE: on with the installation

### Seen before

- **Several photos:** two in a row, cut to squares. The whole photo is one tap away.
- **Other files** in the same message keep their order and the full width.
- **One photo** alone looks as before.
- **Opened:** the whole photo is visible. Plus, minus and Fit change its size, between 100 and 500 percent.
- **By finger:** two fingers enlarge, one finger moves. **By mouse:** the wheel enlarges, dragging moves. **By keyboard:** plus, minus, zero and the arrow keys.
- **While it loads** the picture cannot be enlarged, so “Retry” stays where it is.
- **Closing** with Escape or the cross leads back to the photo that was opened.
- **Limit:** a tall or a wide photo loses its edges in the row. That is the design.
- **Limit:** the gestures were tried in a browser with invented touches, not on a real phone.
- **What the owner has to do:** nothing.

### Constitution check

One completed run on the record on 29 December 2026 at 16:16 Pacific, 113 standards, 2 possible points, both answered here:

- **100 to 500 percent are fixed (Judgment Within Floors):** right, these are two fixed numbers. They decide nothing about a message or a person. 100 percent is the whole picture, so smaller shows nothing more. At 500 percent a photo is seen in single dots on most screens. Nothing is refused: the picture stays open and simply does not grow further. Whoever needs more can save the picture as before.
- **The real page is looked at after the installation (Live-User-Channel Proof Before Done):** the real page code was run in a real browser at two sizes with invented photos, with fingers sent by the browser, wheel, trackpad and keys. A real finger on a real phone was not part of it, and the paper says so. The look at the installed page is in the list of looks with its owner, and nobody calls it done for a person before that.

### Framework generality

No framework difference. The page shows the pictures of a conversation, whichever program answers in it.

## Member: The daily usage forecast stands in the list of default jobs

- **Harm:** A default job that was added on 29 December 2026 had no line in the docs. The docs check of the repository therefore failed on the main branch, and it fails for every change after it: 84 % of the jobs are described, and the limit is 85 %. A reader of the page did not learn that the job exists.
- **Smallest change:** one line in the table of default jobs: name, time, no model, and what it does; and one sentence on the page about more than one account, where a reader would look for it. This is the simplest way: lowering the limit would hide the next missing line.
- **Left out on purpose:** the job itself, the limit of the check, and the other jobs that have only a short mention. That the check runs before a change is taken in, and not only after, is asked for separately.

### Summary of the change

One line for token-pacing-daily in the table of site/src/content/docs/reference/default-jobs.md, and one sentence in site/src/content/docs/features/codex-account-pool.md.

### Decision-point inventory

None is added.

### 1. Over-block

None. The line refuses nothing, and the docs check stops failing for changes that have nothing to do with it.

### 2. Under-block

None. The limit of the check stays where it was.

### 3. Level-of-abstraction fit

Simplest sound route: the page that lists the default jobs, and the page on more than one account.

### Framework generality

The page names no agent program. The job calls no model.

### 4. Signal and authority

None is added. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The docs check of the repository and its weekly report read the pages. Nothing else does.

### 6. External surfaces

One line in the table of the docs page on default jobs, and one sentence on the page about more than one Codex account.

### 7. Multi-machine posture

A page of the docs. It is the same on every computer, and nothing runs because of it.

### 8. Rollback cost

Revert the commit. The docs check then fails again.

### Conclusion

The docs are complete enough again, and the check on the main branch is green. Measured on 29 December 2026 on the base of this change: without the line the docs check ends with an error and names "job 84% < 85%"; with the line it passes with 85 %, and with the sentence on the second page it stands at 86 %. It takes about one second.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, start or repeat is added.

### Evidence pointers

none is new; the docs check of the repository fails without the line and passes with it. Measured on 29 December 2026 on the base of this change: without the line the docs check ends with an error and names "job 84% < 85%"; with the line it passes with 85 %, and with the sentence on the second page it stands at 86 %. It takes about one second.

### Seen before

- **Searched:** the docs pages for the name of the job, and the page on which the other default jobs stand.
- **Found:** no mention; one table that holds all others.
- **Reused:** that table and its words for a job that calls no model.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named two points, both about the limit of the docs check and not about the new line.

- **A limit of 85 % lets default jobs stand without a docs entry.** Right about the limit, and this change goes past it: it was the one default job with no mention at all. With the line, none of the 43 jobs is without a mention; 31 are described and 12 are named briefly. The limit itself is not changed here.
- **Nobody shows why the limit is exactly 85 %.** Right. The limit is older than this change and stays where it was. This change does not lower it, which would have been the other way to make the check pass.

### Second-pass review

**Reviewer:** Claude Builder One, a session that did not write the change, read both places and the job's own file on 29 December 2026.

**Verdict:** CODE PASS on 29 December 2026 on head 3a976add1652f866e9db9d21b0ba0e13fd465439.

1. The name, the time, that it is a script without a model, that it is switched on, and what it records are the same as in the job's own file. Checked.
2. Four lines in two docs files change, and nothing else. The sentence on the second page was compared with the script of the job. Checked.
3. The owner of the job confirmed the line on the same day and gave the sentence for the second page.

Tier 1. Runtime file: site/src/content/docs/reference/default-jobs.md, site/src/content/docs/features/codex-account-pool.md. Test file: none is new; the docs check of the repository fails without the line and passes with it.

- **Harm removed.** A default job that was added on 29 December 2026 had no line in the docs. The docs check of the repository therefore failed on the main branch, and it fails for every change after it: 84 % of the jobs are described, and the limit is 85 %. A reader of the page did not learn that the job exists.
- **Smallest change.** One line in the table of default jobs: name, time, no model, and what it does; and one sentence on the page about more than one account, where a reader would look for it. This is the simplest way: lowering the limit would hide the next missing line.
- **Left out on purpose.** The job itself, the limit of the check, and the other jobs that have only a short mention. That the check runs before a change is taken in, and not only after, is asked for separately.
- **Over-block and under-block.** None. No program reads this page to decide anything. The docs check counts whether each job is named.
- **Failure.** If the job changes its time later, the line is out of date until somebody corrects it, as with every other line of the table.
- **Does the server wait?** None.
- **Layer and authority.** None is added. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A page of the docs. It is the same on every computer, and nothing runs because of it.
- **External surfaces.** One line in the table of the docs page on default jobs, and one sentence on the page about more than one Codex account.
- **Rollback.** Revert the commit. The docs check then fails again.
- LIVE: on with its landing; the page is read on the docs site

### Seen before

- **Searched:** the docs pages for the name of the job, and the page on which the other default jobs stand.
- **Found:** no mention; one table that holds all others.
- **Reused:** that table and its words for a job that calls no model.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named two points, both about the limit of the docs check and not about the new line.

- **A limit of 85 % lets default jobs stand without a docs entry.** Right about the limit, and this change goes past it: it was the one default job with no mention at all. With the line, none of the 43 jobs is without a mention; 31 are described and 12 are named briefly. The limit itself is not changed here.
- **Nobody shows why the limit is exactly 85 %.** Right. The limit is older than this change and stays where it was. This change does not lower it, which would have been the other way to make the check pass.

### Framework generality

The page names no agent program. The job calls no model.

## Member: Older chats stay in the list when one computer answers late

- **Harm:** The list of chats is put together from several computers. When one of them gave no answer in time, its chats were missing from every page after the first one, and from every long read. In the app and on the web page older chats disappeared for a moment and came back with the next read. Seen on 28 December 2026 in two reads in a row.
- **Smallest change:** A later page and a long read wait for every computer exactly as long as before. Only when a computer then gives no answer do its last known chats stand in, those that belong after the place where the page begins. The computer stays named as not answered, and the read stays marked as incomplete.
- **Left out on purpose:** The first page still does not wait for a silent computer. There is no new waiting time, no new question to another computer, nothing on the disk, no change in the app and none on the web page. After a restart of the server the memory is empty, and until the first answer such a read has the same gap as before. A list that was never read completely before the computer fell silent shows only what was read of it, and says that it is incomplete.

### Summary of the change

ConversationKnownRows keeps one ordered list per machine and reader. Every answered page replaces the stretch it covers. GET /mobile/conversations uses it for machines that stayed silent: rows strictly after the cursor, without a chat whose newer copy stands before it. The first page is taken from the same rows, so that the next page continues it; the older memory by address only decides how long to wait, and is kept apart per reader. An answer without rows voids both memories the moment it comes in, also pages still on their way.

### Decision-point inventory

Why does a remembered first page now come from the same rows? Its own copy can be older than what a later page or a long read has learned since. A chat that moved up in between would then stand on neither page. Can a chat stand twice? A chat with a newer copy known here, before the place where the page begins, is left out. Can an old answer that arrives late undo a newer one? No. Every question to a computer gets a number, and an answer to an older question changes nothing that a newer one, or a refusal, has settled. Whose rows are they? Those of the person who reads, or of a service that names nobody; for a person who cannot be told, nothing is remembered. Who may see a row? That is decided again at every read, as for the first page.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

After a restart, and for a reader who has not read the list before, nothing is remembered yet. A chat that changed on the silent computer meanwhile shows its older state until that computer answers.

### 3. Level-of-abstraction fit

Simplest sound route: In the one route that puts the list together, after the existing wait.

### Framework generality

It holds for every session program alike: this is the list of chats, not a session.

### 4. Signal and authority

None is added. Rows pass the same checks for the reader as fresh ones, at every read. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The mark for an incomplete list stays, so nothing that needs the whole list acts on remembered rows. Pinned chats and the count of unread chats see them as they see those of the first page. A remembered row is no answer: no quiet agent chat is folded because of it, and a chat that this computer holds too, with an older date, is listed once: the server remembers which chats a list has shown, and leaves out only those.

### 6. External surfaces

The answer of the list may hold older rows of a computer that did not answer, on later pages and in long reads too. With `waiting=1` it says for such a computer how old they are. No page and no app screen changes.

### 7. Multi-machine posture

This is about several machines. With one machine nothing changes. With several, the machine that is asked keeps the last known rows of each other one for itself; nothing is sent to anybody.

### 8. Rollback cost

Reverting brings the gap back at once. Nothing is stored, so nothing needs cleaning up.

### Conclusion

A computer that is late no longer takes its chats out of the list. To be looked at after the installation, reading only: the full list is read one hundred times while one computer gives no answer. How many chats are missing? The aim is none.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing repeats and nothing is started by it.

### Evidence pointers

tests/integration/conversation-list-pins.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/unit/conversation-peer-pages.test.ts, tests/unit/quiet-agent-chats.test.ts. To be looked at after the installation, reading only: the full list is read one hundred times while one computer gives no answer. How many chats are missing? The aim is none.

### Seen before

- **Searched:** the list over all computers, the memory for its first page, and their tests.
- **Reused:** the rules of the first page: rows per reader, checked again at every read, dropped after a refusal, bounded and in memory only.
- **Not reused:** its storage by address. A later page has a new address each time, because its place in the list moves with every message. So the rows are kept as one list per computer and reader.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named two points; both are answered here.

- **Verify the state, not its symbol.** Right in one case: when two reads overlap, the one that asked first can see the newer state, and its rows then count as the older ones. The order of asking is used because it is known for every answer and needs nothing from the other computer. The harm is small and ends by itself: remembered rows are shown only while a computer is silent, are marked as older, and the next answer replaces them.
- **No deferrals.** The behaviour itself is proved before the change lands: the cases read the whole list with a silent computer and count every chat. The look after the installation only confirms it on running computers; it stands on the builder's list of looks and is reported to the project that ordered the change.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the code and the tests on 28 December 2026 and every later difference on 29 December 2026.

**Verdict:** CODE PASS on 29 December 2026 on head 073da8032df2ceef38e0c2ce1476e496d7a0ee28, carried on 29 December 2026 to head 7cc46ac3475c109b8102997e62fbb10a5982381d.

1. First reading: a refusal on one kind of read cleared only one of two memories. Now one place voids both when the answer comes in, also pages still on their way. Checked.
2. First reading: a first page of a length that was never asked for before had nothing to show for a silent computer. It now uses the known rows. Checked.
3. First reading: a copy that was too old could hide a chat, and a late old answer could bring one back. Both are closed. Checked.
4. Second reading: remembered rows now come from one place only, kept apart by reader, whether the counts of unread messages are on or off; a person who cannot be told gets none. Checked.
5. A chat that moves to the top on a silent computer while somebody scrolls is seen after the next refresh, as today. Accepted.
6. On the present base a chat that this computer also holds, with an older date, could come twice, and the first repairs of that could leave it out. Now a list leaves out a chat only if this very list has really shown it. Checked with a late date, a refresh that ends at the same chat, a restart and another reader.
7. A row that was still hidden from the reader counted as shown. Only the rows that are returned count now. Checked.
8. The limit on remembered pages did not limit what one page held on to. A page now keeps only the mark of the page before. Checked with twelve pages and a limit of two.
9. The change was moved to the present release. A program compared the changed lines of the source with those the reader approved: all 307 are equal.
10. After the last move to a newer release some test lines differ from the ones first approved, and the reader confirmed them. Two cases wait until remembered rows are gone or read the list once in full first. One older case, with one chat a page over several computers, expected two chats twice; with this change each comes once, and all three chats are still there. Checked.

Tier 1. Runtime file: src/server/conversationKnownRows.ts, src/server/conversationListShown.ts, src/server/conversationPeerPages.ts, src/server/mobileConversationRoutes.ts, src/server/quietAgentChats.ts. Test file: tests/integration/conversation-list-pins.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/unit/conversation-peer-pages.test.ts, tests/unit/quiet-agent-chats.test.ts.

- **Harm removed.** The list of chats is put together from several computers. When one of them gave no answer in time, its chats were missing from every page after the first one, and from every long read. In the app and on the web page older chats disappeared for a moment and came back with the next read. Seen on 28 December 2026 in two reads in a row.
- **Smallest change.** A later page and a long read wait for every computer exactly as long as before. Only when a computer then gives no answer do its last known chats stand in, those that belong after the place where the page begins. The computer stays named as not answered, and the read stays marked as incomplete.
- **Left out on purpose.** The first page still does not wait for a silent computer. There is no new waiting time, no new question to another computer, nothing on the disk, no change in the app and none on the web page. After a restart of the server the memory is empty, and until the first answer such a read has the same gap as before. A list that was never read completely before the computer fell silent shows only what was read of it, and says that it is incomplete.
- **Over-block and under-block.** Which chats the list shows for a computer that gives no answer.
- **Failure.** If nothing is known of a silent computer, its chats are missing as before, and the answer says so as before.
- **Does the server wait?** None is added. A later page and a long read wait as long as before.
- **Layer and authority.** None is added. Rows pass the same checks for the reader as fresh ones, at every read. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about several machines. With one machine nothing changes. With several, the machine that is asked keeps the last known rows of each other one for itself; nothing is sent to anybody.
- **External surfaces.** The answer of the list may hold older rows of a computer that did not answer, on later pages and in long reads too. With `waiting=1` it says for such a computer how old they are. No page and no app screen changes.
- **Rollback.** Reverting brings the gap back at once. Nothing is stored, so nothing needs cleaning up.
- LIVE: on with the installation

### Seen before

- **Searched:** the list over all computers, the memory for its first page, and their tests.
- **Reused:** the rules of the first page: rows per reader, checked again at every read, dropped after a refusal, bounded and in memory only.
- **Not reused:** its storage by address. A later page has a new address each time, because its place in the list moves with every message. So the rows are kept as one list per computer and reader.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named two points; both are answered here.

- **Verify the state, not its symbol.** Right in one case: when two reads overlap, the one that asked first can see the newer state, and its rows then count as the older ones. The order of asking is used because it is known for every answer and needs nothing from the other computer. The harm is small and ends by itself: remembered rows are shown only while a computer is silent, are marked as older, and the next answer replaces them.
- **No deferrals.** The behaviour itself is proved before the change lands: the cases read the whole list with a silent computer and count every chat. The look after the installation only confirms it on running computers; it stands on the builder's list of looks and is reported to the project that ordered the change.

### Framework generality

It holds for every session program alike: this is the list of chats, not a session.
