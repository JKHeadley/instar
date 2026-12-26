# Side-Effects Review — Group: the Work and Devices pages show what is really so

**Version / slug:** `group-work-and-devices-pages-show-what-is-so`

**Change class:** correction — corrects: observed: on 26 December 2026 seven paused projects were missing from the Work page, so their owner could not choose there which one starts again; on 26 December 2026, in Chrome with made-up devices, the Devices page said "Removed." while the device was still active; two members change no behaviour — surface: the project list of the Work page and the Devices page of the dashboard

1. **Harm, one per member:** (1) The Work page left out projects at rest that no progress check follows. On 26 December 2026 seven such projects were missing, so their owner could not see there that they exist, nor choose which one starts again. The records also never kept the day of a pause. (2) When no machine had confirmed a removal, or when the owner first had to confirm it, the Devices page still said "Removed." The device kept its access, and the person had no reason to look again. Read in the code and seen in Chrome with made-up devices on 26 December 2026. No real case has been counted. (3) A full test run of another change was red although that change had no part in it. One test took a short-lived copy of its own shell for the program it waits for, and counted two shells instead of one. Seen once, on 26 December 2026; the run had to be repeated. (4) Nothing a person sees is wrong here. The part of the server that sends a message to another agent wrote its answer straight into the web response. Another part that needs the same answer would have to imitate a web response, and a missed status then turns a message that was sent into an apparent failure.
2. **Smallest change:** (1) The read that lists the active projects lists the paused ones too, and the page folds all paused projects into one closed line at the end. A record keeps the time of its pause from the moment it is paused. A tracked project says since when its owner paused it, and the reason under an unchecked row is a clearer sentence. (2) The page reads what the answer to a removal says, and checks the list of devices once before it says "Removed." (3) One expression in one wait of one test, with two lines of comment. (4) The same function returns the status and the text of its answer, and one line writes them into the web response.
3. **Left out:** (1) A button that starts a project again, a new setting, a new check and a new route. No day is guessed: an older pause reads "Pause date unknown" until its known day is entered. (2) The server, access, pairing, who may remove a device, and the buttons Approve and Decline. (3) The length of the pause, the check inside the case, every other case and every other test file. (4) Who may send, how a message is delivered, when it is tried again, and every word of an answer. The repair that will use the new form is a change of its own.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| All paused projects stand in one closed line at the end, each with its name and the day of its pause | group-work-and-devices-pages-show-what-is-so.md | upgrades/side-effects/work-and-devices-pages-show-what-is-so.eli16.md |
| The Devices page reads what the answer to a removal says and checks its list once before it says "Removed." | group-work-and-devices-pages-show-what-is-so.md | upgrades/side-effects/work-and-devices-pages-show-what-is-so.eli16.md |
| Test only: one expression in one wait | group-work-and-devices-pages-show-what-is-so.md | upgrades/side-effects/work-and-devices-pages-show-what-is-so.eli16.md |
| Status and text of every answer stay the same; the answer can be used without imitating a web response | group-work-and-devices-pages-show-what-is-so.md | upgrades/side-effects/work-and-devices-pages-show-what-is-so.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** two correct what was seen on a page, one corrects a test, one prepares a repair, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A paused record is left out when its chat has an active or a tracked project, or when the project was closed. A day that cannot be read or lies in the future is refused. While the owner is asked, the button Remove is gone until the page is opened again; "Check again" stands in its place and only reads.
2. **Under-block:** A project that rests without a paused record still reads "Quiet since" its last message. The protection against a second question to the owner starts when the answer arrives; a read in between can draw the button Remove again.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Finished cards of a paused project stand under it now. The conversation tree, the restart rule and the checks read active records and are unchanged. The Devices page reads the list of devices through the same route as before. The advice that is added to an answer comes in the same order as before, and a claimed reply is released at the same moment.
6. **External surfaces:** the project list of the Work page and the read behind it, which returns more rows in a state the apps already know; the words after a removal and one new button on the Devices page.
7. **Multi-machine posture:** as in the members' records: the Work page reads the copied project records, and the Devices page lists the devices of the machine that serves it, as before.
8. **Rollback cost:** revert the commit, or one member's files. No migration; the time of a pause is one optional field that an older version skips.

## Framework generality

The pages and the reads behind them do not depend on the program that runs in a session (claude-code, codex-cli, gemini-cli).

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Tests with made-up projects: a paused record is one row with its day, or with the words that the day is unknown; an active or a tracked project of the same chat wins, and a closed one stays away. The record keeps the time while other fields change, drops it when the project is active again, and refuses a day in the future. The line opens for a link and stays as it was left. The running server lists a paused project with its purpose and its day.
- Eight cases of the page test fail without the change: no machine confirmed, an answer without words, the owner was asked, and a fresh list that still shows the device, does not hold it or cannot be read.
- The cause was shown with a copy of the test in which the shell copies itself between the two looks of the wait: with the old wait the same case failed with the same message as in the red run, with the new wait all four cases passed.
- Four answers were compared exactly on the old and on the new source and are the same: sent, refused, a reference that is no longer current, and a reply that is already under way. No case fails without the change, because nothing changes in what it does.

## 6b. Operator-surface quality

New are the closed line for paused projects, a button to check a removal again, and a few sentences.

## 6c. Delight the user

Paused projects stand in one closed line of the Work page, and a device is called removed only when it is.

Before: upgrades/side-effects/shots/paused-projects-in-one-folded-row/before-390.png
After: upgrades/side-effects/shots/paused-projects-in-one-folded-row/after-390.png
Before: upgrades/side-effects/shots/paused-projects-in-one-folded-row/before-1280.png
After: upgrades/side-effects/shots/paused-projects-in-one-folded-row/after-1280.png
Before: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/before-owner-is-asked-390.png
After: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/after-owner-is-asked-390.png
Before: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/before-owner-is-asked-1280.png
After: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/after-owner-is-asked-1280.png
Before: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/before-no-machine-confirmed-390.png
After: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/after-no-machine-confirmed-390.png
Before: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/before-no-machine-confirmed-1280.png
After: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/after-no-machine-confirmed-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. After a tap on Remove the page reads the list of devices once more.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the paused projects, three possible points, answered in the record, one run for the removal words, 113 standards, four possible points, all answered in the record, one run for the test about running shells, 113 standards, one point, and the text was corrected after it, one run for the answer to a sent message, 113 standards, two possible points, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built neither page), each one opened:** upgrades/side-effects/shots/paused-projects-in-one-folded-row/before-390.png, upgrades/side-effects/shots/paused-projects-in-one-folded-row/after-390.png, upgrades/side-effects/shots/paused-projects-in-one-folded-row/before-1280.png, upgrades/side-effects/shots/paused-projects-in-one-folded-row/after-1280.png, upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/before-owner-is-asked-390.png, upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/after-owner-is-asked-390.png, upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/before-owner-is-asked-1280.png, upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/after-owner-is-asked-1280.png, upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/before-no-machine-confirmed-390.png, upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/after-no-machine-confirmed-390.png, upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/before-no-machine-confirmed-1280.png, upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/after-no-machine-confirmed-1280.png, and the opened line in upgrades/side-effects/shots/paused-projects-in-one-folded-row/after-open-390.png and upgrades/side-effects/shots/paused-projects-in-one-folded-row/after-open-1280.png. The pictures before show the paused projects missing and the word "Removed." beside a device that is still listed; the pictures after show the closed and the opened line, and say plainly that the device is not removed yet. Only made-up projects and devices are in them.

## Member: The Work page lists paused projects too, in one line that opens

- **Harm:** The Work page left out projects at rest that no progress check follows. On 26 December 2026 seven such projects were missing, so their owner could not see there that they exist, nor choose which one starts again. The records also never kept the day of a pause.
- **Smallest change:** The read that already lists the active projects from the registry lists the paused ones too, and the page folds all paused projects into one closed line at the end. A record keeps the time of its pause from the moment it is paused. Two wordings on the same rows go with it: a tracked project says "Paused by you since" and the day, and the reason under an unchecked row is a clearer sentence.
- **Left out on purpose:** A button that starts a project again, a new setting, a new check, a new route. No day is guessed: an older pause reads "Pause date unknown" until its known day is entered.

### Summary of the change

readRegistryTopics also takes the paused records, one for each chat, and composeProjects gives them the state paused with the day. InitiativeTracker.update sets and clears pausedAt with the status and takes a known earlier time. projectsView puts paused rows in a group of their own, and projectsSection draws it with the fold that the finished projects use.

### Decision-point inventory

An active or a tracked project always wins over a paused record of the same chat. A tracked project brings its own state, and a pause by the owner is one of them. A missing day is said and never replaced by the time of the last edit or message.

### 1. Over-block

A paused record counts whatever its kind, but only when its chat has no active project and is not tracked, and not when the project was closed. Two paused records of one chat are one row, the newest first. A record that was paused before this change has no day. A wrong or future day cannot be entered.

### 2. Under-block

A project that rests without a paused record still reads "Quiet since" its last message. Marking it as paused is a decision about the project, not a guess by this read.

### 3. Level-of-abstraction fit

Simplest sound route: The rows are made where the active ones are made, and the day is kept where the status is kept.

### Framework generality

A list of projects says what rests and since when, from the records the agent keeps. It works for any agent framework, because it reads no session.

### 4. Signal and authority

The page shows more, and one time is kept with the status. Nothing is closed, moved or decided. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment and no model call.

### 5. Interactions

Finished cards of a paused project now stand under it instead of only on the board; open ones are on the board as before. The conversation tree, the restart rule and the checks read active records and are unchanged. A link to a paused project opens the line and the row.

### 6. External surfaces

The Work page folds the paused projects. The apps that use the same read get more rows in a state they already know. Only the owner gets them; a team member gets an empty list, as before.

### 6b. Operator-surface quality

1. Leads with the primary action: yes. The projects that run stand open at the top, as before. Only the paused ones, which ask for nothing, stand behind one line at the end; the line says how many there are.
2. Zero raw internals: yes. A name, a state in words and a day. A day nobody recorded reads "Pause date unknown".
3. Destructive actions: there are none here, and none is added.
4. Plain language and phone width: yes. The line is at least 44 pixels high, and the whole line opens it. At 390 pixels the day stands under the name and nothing runs off the side.

### 6c. Delight the user

A person who wants to start something again finds everything that rests in one place, and the list of what runs gets shorter.

1. Clear visual hierarchy: what runs comes first, what rests comes last and in quieter type.
2. One obvious next action: a row opens the project, as before. The line of the paused ones has the same arrow as every row.
3. Calm spacing and type: the same type and distances as the Finished line.
4. No internal ids or raw formatting: names, words and days only.
5. Polish matched across surfaces: phone and computer show the same line. The apps show this page; where they use the read directly, they get more rows in a state they already know.

The pictures show made-up projects.

The section as it opens. Phone

- Before: upgrades/side-effects/shots/paused-projects-in-one-folded-row/before-390.png

![Before: The section as it opens. Phone](shots/paused-projects-in-one-folded-row/before-390.png)

- After: upgrades/side-effects/shots/paused-projects-in-one-folded-row/after-390.png

![After: The section as it opens. Phone](shots/paused-projects-in-one-folded-row/after-390.png)

The paused line opened. Phone

- Before: upgrades/side-effects/shots/paused-projects-in-one-folded-row/before-390.png

![Before: The paused line opened. Phone](shots/paused-projects-in-one-folded-row/before-390.png)

- After: upgrades/side-effects/shots/paused-projects-in-one-folded-row/after-open-390.png

![After: The paused line opened. Phone](shots/paused-projects-in-one-folded-row/after-open-390.png)

The section as it opens. Computer

- Before: upgrades/side-effects/shots/paused-projects-in-one-folded-row/before-1280.png

![Before: The section as it opens. Computer](shots/paused-projects-in-one-folded-row/before-1280.png)

- After: upgrades/side-effects/shots/paused-projects-in-one-folded-row/after-1280.png

![After: The section as it opens. Computer](shots/paused-projects-in-one-folded-row/after-1280.png)

The paused line opened. Computer

- Before: upgrades/side-effects/shots/paused-projects-in-one-folded-row/before-1280.png

![Before: The paused line opened. Computer](shots/paused-projects-in-one-folded-row/before-1280.png)

- After: upgrades/side-effects/shots/paused-projects-in-one-folded-row/after-open-1280.png

![After: The paused line opened. Computer](shots/paused-projects-in-one-folded-row/after-open-1280.png)

### 7. Multi-machine posture

The registry is this computer's own, as before. An empty one next to another computer is named as not checked.

### 8. Rollback cost

Revert the commit. No migration or state repair; the extra field stays unread.

### Conclusion

The list is complete: what runs, what is quiet and what rests. How it reads on the running page is looked at after the installation. Tests with invented projects: a paused record is one row with the day of its pause, or with the words that the day is unknown; an active or a tracked project of the same chat wins, and a closed one stays away. The record keeps the time while other fields change, drops it when the project is active again, and refuses a day in the future. On the page the paused projects stand in one closed line that opens for a link and stays as it was left. The running server lists a paused project with its purpose and its day.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

### Evidence pointers

tests/unit/work-projects-read.test.ts, tests/unit/console-project-rows.test.ts, tests/unit/InitiativeTracker.test.ts, tests/e2e/project-roster-inventory-alive.test.ts. Tests with invented projects: a paused record is one row with the day of its pause, or with the words that the day is unknown; an active or a tracked project of the same chat wins, and a closed one stays away. The record keeps the time while other fields change, drops it when the project is active again, and refuses a day in the future. On the page the paused projects stand in one closed line that opens for a link and stays as it was left. The running server lists a paused project with its purpose and its day.

### Seen before

- **Searched:** every reader of the project registry for the Work page, the fold for finished projects, and every place that keeps the time of a pause.
- **Found:** the read asked only for active records; a fold with the same behaviour existed for finished projects; a pause by the owner of a tracked project keeps its day, a pause of a record did not.
- **Changed:** the same read, the same fold code for both groups, one more field on the record. No second list was built.

### Constitution check

One completed run, three possible points, answered here; the code stays.

- **A multi-machine entity:** right as a limit that is older than this change. The project records are kept by one computer, and an empty registry next to another computer is named as not checked. Sharing the records between computers would be a new exchange and belongs in a change of its own.
- **An agent serves a team:** right that a team member gets an empty list. That is older than this change and is not touched by it. Which projects a member may see is a decision about access and belongs in a change of its own.
- **Verify the state, not its symbol:** does not apply here. Tracking is not taken as proof that a project runs. A tracked project brings its own state from its checks, and a pause by its owner is one of these states and is shown with its day. The paused record of the same chat is left out so that one project is not listed twice.

### Second-pass review

**Reviewer:** No Security Stalls, a separate session that did not write the code, for the code; Design Standards for the pictures.

**Verdict:** PASS on the code, on 26 December 2026, by reading and by comparing it with the real records, without a blocker. The proof is the run named in this record, not this reading.

1. Of all paused records only a few belong to a chat. One of these chats has an active project and stays out; the others become rows.
2. The time of a pause is set on the change to paused, kept on a second one and gone in every other state. A future or unreadable time, or one for a record that is not paused, is refused.
3. A finished card of a paused project that nobody checks now stands under its project.
4. Three wordings were asked for and are done: a comment that no longer held, "active project" instead of "active record", and both wordings outside the first harm named under the smallest change.

Design Standards, a session that did not write the change either, looked at all six pictures on the same day: **PASS**. The paused project moves out of the active list into one folded line; opened, each pause date or "Pause date unknown" stands beneath the name on a phone and beside it on a computer. Nothing is clipped and no extra tap is needed.

**Pictures reviewed (Design Standards):**

- upgrades/side-effects/shots/paused-projects-in-one-folded-row/before-390.png
- upgrades/side-effects/shots/paused-projects-in-one-folded-row/after-390.png
- upgrades/side-effects/shots/paused-projects-in-one-folded-row/after-open-390.png
- upgrades/side-effects/shots/paused-projects-in-one-folded-row/before-1280.png
- upgrades/side-effects/shots/paused-projects-in-one-folded-row/after-1280.png
- upgrades/side-effects/shots/paused-projects-in-one-folded-row/after-open-1280.png

Tier 1. Runtime file: dashboard/console/console.css, dashboard/console/projects-model.js, dashboard/console/projects.js, src/core/InitiativeTracker.ts, src/core/workFrontDoorsGraph.ts, src/server/workProjectsRoutes.ts. Test file: tests/unit/work-projects-read.test.ts, tests/unit/console-project-rows.test.ts, tests/unit/InitiativeTracker.test.ts, tests/e2e/project-roster-inventory-alive.test.ts.

- **Harm removed.** The Work page left out projects at rest that no progress check follows. On 26 December 2026 seven such projects were missing, so their owner could not see there that they exist, nor choose which one starts again. The records also never kept the day of a pause.
- **Smallest change.** The read that already lists the active projects from the registry lists the paused ones too, and the page folds all paused projects into one closed line at the end. A record keeps the time of its pause from the moment it is paused. Two wordings on the same rows go with it: a tracked project says "Paused by you since" and the day, and the reason under an unchecked row is a clearer sentence.
- **Left out on purpose.** A button that starts a project again, a new setting, a new check, a new route. No day is guessed: an older pause reads "Pause date unknown" until its known day is entered.
- **Over-block and under-block.** A paused record counts whatever its kind, but only when its chat has no active project and is not tracked, and not when the project was closed. Two paused records of one chat are one row, the newest first. A record that was paused before this change has no day. A wrong or future day cannot be entered.
- **Failure.** When the records cannot be read, the page names that gap as before. A record with an unreadable day says that the day is unknown.
- **Does the server wait?** No. The registry is in memory; the read asks it a second time for the paused records.
- **Layer and authority.** The page shows more, and one time is kept with the status. Nothing is closed, moved or decided. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The registry is this computer's own, as before. An empty one next to another computer is named as not checked.
- **External surfaces.** The Work page folds the paused projects. The apps that use the same read get more rows in a state they already know. Only the owner gets them; a team member gets an empty list, as before.
- **Rollback.** Revert the commit. The field `pausedAt` then stays on the records unread and harms nothing.

### Seen before

- **Searched:** every reader of the project registry for the Work page, the fold for finished projects, and every place that keeps the time of a pause.
- **Found:** the read asked only for active records; a fold with the same behaviour existed for finished projects; a pause by the owner of a tracked project keeps its day, a pause of a record did not.
- **Changed:** the same read, the same fold code for both groups, one more field on the record. No second list was built.

### Constitution check

One completed run, three possible points, answered here; the code stays.

- **A multi-machine entity:** right as a limit that is older than this change. The project records are kept by one computer, and an empty registry next to another computer is named as not checked. Sharing the records between computers would be a new exchange and belongs in a change of its own.
- **An agent serves a team:** right that a team member gets an empty list. That is older than this change and is not touched by it. Which projects a member may see is a decision about access and belongs in a change of its own.
- **Verify the state, not its symbol:** does not apply here. Tracking is not taken as proof that a project runs. A tracked project brings its own state from its checks, and a pause by its owner is one of these states and is shown with its day. The paused record of the same chat is left out so that one project is not listed twice.

### Framework generality

A list of projects says what rests and since when, from the records the agent keeps. It works for any agent framework, because it reads no session.

## Member: A removed device is called removed only when that is confirmed

- **Harm:** when no machine had confirmed a removal, or when the owner first had to confirm it, the Devices page still said "Removed." The device kept its access, and the person had no reason to look again. Read in the code and seen in Chrome with made-up devices on 26 December 2026. No real case has been counted.
- **Smallest change:** the page reads what the answer to a removal says, and checks the list of devices once before it says "Removed."
- **Left out on purpose:** the server, access, pairing, who may remove a device, the buttons Approve and Decline, and the Devices tab inside the console, which already tells "not yet" from "done".

### Summary of the change

pair.js: act() accepts a function that reads the answer and returns the words. removalWords() says "Removed." only for revoked: true and a row with status revoked in a fresh read of /mobile/devices, taken before the page filters the list. A pending-owner-confirm answer puts the device into a set in page memory; its row gets Check again, which only reads. After every other outcome the Remove button is enabled again. Tier 1.

### Decision-point inventory

None. The page reports what the server decided; it decides nothing about access.

### 1. Over-block

Remove is not offered for a device the owner was already asked about, until the page is loaded again. If the owner says no or lets the question lapse, the page cannot know it: the row keeps its sentence and has no Remove button until the page is opened again.

### 2. Under-block

The protection against a second question starts when the answer arrives. While the first request is still on its way, the regular read can draw the Remove button again, and a second press then would ask the owner twice. The page shows "Removed" only after the agent confirms removal and a fresh read of its own device list shows that device as revoked.

### 3. Level-of-abstraction fit

Simplest sound route: the page that shows the answer. The server already gives the right answer; only the page read it wrongly.

### Framework generality

No difference: the page is the same for claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The regular read of the page every ten seconds goes on as before and draws the same rows. Approve and Decline use the same function with fixed words, as before.

### 6. External surfaces

One page of the dashboard. The line at the bottom says what is confirmed, a row can say "Not removed yet. The owner was asked." with the button Check again, and the question before a removal makes no promise about time.

### 6b. Operator-surface quality

The line after a removal says what is true. One row can carry a second sentence and the button Check again in place of Remove. No raw values or ids are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

The person who removes a lost phone can trust the word "Removed."

1. Clear visual hierarchy: the name of the device first, its state below it, one button beside it.
2. One obvious next action: Remove again, or Check again when the owner was asked.
3. Calm spacing and type: the same row and the same button style as before.
4. No internal ids or raw formatting: the sentences come from the agent in plain words.
5. Polish matched across surfaces: phone and computer behave the same, and the page now agrees with the Devices tab of the console.

The pictures show both versions with made-up devices in Chrome on 26 December 2026, with the answers the server gives today. They do not show a live dashboard or a physical phone, and no real device was removed. A confirmed removal looks the same as before: the row goes and the line says "Removed.", so no pair of pictures is shown for it.

No machine has confirmed the removal. Phone

- Before: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/before-no-machine-confirmed-390.png

![Before: No machine has confirmed the removal. Phone](shots/a-removed-device-is-called-removed-only-when-confirmed/before-no-machine-confirmed-390.png)

- After: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/after-no-machine-confirmed-390.png

![After: No machine has confirmed the removal. Phone](shots/a-removed-device-is-called-removed-only-when-confirmed/after-no-machine-confirmed-390.png)

No machine has confirmed the removal. Computer

- Before: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/before-no-machine-confirmed-1280.png

![Before: No machine has confirmed the removal. Computer](shots/a-removed-device-is-called-removed-only-when-confirmed/before-no-machine-confirmed-1280.png)

- After: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/after-no-machine-confirmed-1280.png

![After: No machine has confirmed the removal. Computer](shots/a-removed-device-is-called-removed-only-when-confirmed/after-no-machine-confirmed-1280.png)

The owner was asked to confirm the removal. Phone

- Before: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/before-owner-is-asked-390.png

![Before: The owner was asked to confirm the removal. Phone](shots/a-removed-device-is-called-removed-only-when-confirmed/before-owner-is-asked-390.png)

- After: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/after-owner-is-asked-390.png

![After: The owner was asked to confirm the removal. Phone](shots/a-removed-device-is-called-removed-only-when-confirmed/after-owner-is-asked-390.png)

The owner was asked to confirm the removal. Computer

- Before: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/before-owner-is-asked-1280.png

![Before: The owner was asked to confirm the removal. Computer](shots/a-removed-device-is-called-removed-only-when-confirmed/before-owner-is-asked-1280.png)

- After: upgrades/side-effects/shots/a-removed-device-is-called-removed-only-when-confirmed/after-owner-is-asked-1280.png

![After: The owner was asked to confirm the removal. Computer](shots/a-removed-device-is-called-removed-only-when-confirmed/after-owner-is-asked-1280.png)

### 7. Multi-machine posture

The page lists the devices of the machine that serves it, as before. If another machine holds the device and does not confirm, the page now says so.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The page no longer says "Removed." while the removal is still open. Seen in Chrome at two sizes on 26 December 2026. No time was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One extra read after a removal the person asked for; no loop, no timer and no repeat by itself.

### Evidence pointers

tests/unit/dashboard-pair-page.test.ts. Seen in Chrome at two sizes on 26 December 2026. No time was measured.

### Seen before

- **Searched:** every use of the shared button function on this page, both answers of the server that mean "not yet", the second Devices page in the console, the tests of the page, what has landed on the file and open changes.
- **Found:** the console page was corrected earlier and this page was not. Approve and Decline never get such an answer, so they stay as they are.
- **Not a repeat:** the earlier correction covers only the console page.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Can "Removed." still be wrong?** For the machine that shows the page, no such case is known: its own list must show that device as removed. The page shows "Removed" only after the agent confirms removal and a fresh read of its own device list shows that device as revoked.
- **Must a person open the page again after the owner said no?** Yes, and the paper says so. The page is not told that the owner said no, and the server has no answer that would tell it. A new route for this rare step would be more than the harm asks for.
- **Is it right to take Remove away while the owner is asked?** Every press sends the owner another question in their private chat, and the newest one ends the one before it. That is the harm it prevents. It lasts only until the page is opened again, and access is not changed by it.
- **Is it proven with a real device?** No, and the paper says so. The page ran in Chrome with made-up devices and the answers the server gives today. No real device is removed for a trial.

### Second-pass review

**Reviewer:** Identity and Security Levels, a separate session that did not write the code.

**Verdict:** PASS on the code and the wording, on 26 December 2026, by reading the change and looking at the screen for a question to the owner at phone width. The proof is the run named in this record, not this reading.

1. The way to "Removed." reads the same device in the list before the page filters it.
2. Check again only reads.
3. The screen for a question to the owner is clear at phone width.
4. Limit: if the list cannot be read or no longer holds the device, there is no button until the list recovers.
5. Limit: the protection against a second question starts when the answer arrives; a read in between can draw the Remove button again.

Picture the reviewer names: after-owner-is-asked-390.png. All pictures of this record, taken and looked through by the builder or by script: before-no-machine-confirmed-390.png, before-no-machine-confirmed-1280.png, after-no-machine-confirmed-390.png, after-no-machine-confirmed-1280.png, before-owner-is-asked-390.png, before-owner-is-asked-1280.png, after-owner-is-asked-390.png, after-owner-is-asked-1280.png.

Tier 1. Runtime file: dashboard-pair/pair.js. Test file: tests/unit/dashboard-pair-page.test.ts.

- **Harm removed.** When no machine had confirmed a removal, or when the owner first had to confirm it, the Devices page still said "Removed." The device kept its access, and the person had no reason to look again. Read in the code and seen in Chrome with made-up devices on 26 December 2026. No real case has been counted.
- **Smallest change.** The page reads what the answer to a removal says, and checks the list of devices once before it says "Removed."
- **Left out on purpose.** The server, access, pairing, who may remove a device, the buttons Approve and Decline, and the Devices tab inside the console, which already tells "not yet" from "done".
- **Over-block and under-block.** If a removal is confirmed but the list cannot be read at that moment, the page asks you to check the list again although the device is already gone. That is the safe side.
- **Failure.** If the list cannot be read after a confirmed removal, the page says that the list does not show it yet. If the list stays unreadable or no longer holds the device, there is no row and so no button until the list is back.
- **Does the server wait?** One more read of the device list after a confirmed removal, with the same time limit as every other read of this page.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page lists the devices of the machine that serves it, as before. If another machine holds the device and does not confirm, the page now says so.
- **External surfaces.** One page of the dashboard. The line at the bottom says what is confirmed, a row can say "Not removed yet. The owner was asked." with the button Check again, and the question before a removal makes no promise about time.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every use of the shared button function on this page, both answers of the server that mean "not yet", the second Devices page in the console, the tests of the page, what has landed on the file and open changes.
- **Found:** the console page was corrected earlier and this page was not. Approve and Decline never get such an answer, so they stay as they are.
- **Not a repeat:** the earlier correction covers only the console page.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Can "Removed." still be wrong?** For the machine that shows the page, no such case is known: its own list must show that device as removed. The page shows "Removed" only after the agent confirms removal and a fresh read of its own device list shows that device as revoked.
- **Must a person open the page again after the owner said no?** Yes, and the paper says so. The page is not told that the owner said no, and the server has no answer that would tell it. A new route for this rare step would be more than the harm asks for.
- **Is it right to take Remove away while the owner is asked?** Every press sends the owner another question in their private chat, and the newest one ends the one before it. That is the harm it prevents. It lasts only until the page is opened again, and access is not changed by it.
- **Is it proven with a real device?** No, and the paper says so. The page ran in Chrome with made-up devices and the answers the server gives today. No real device is removed for a trial.

### Framework generality

No difference: the page is the same for claude-code, codex-cli and gemini-cli.

## Member: A test about running shells waits for the sleep itself before it counts

### Three questions

1. **Harm removed, and how often:** a full test run of another change was red although that change had no part in it. Seen once, on 26 December 2026, on the M5; the run had to be repeated.
2. **Smallest change:** one expression in one wait, with two lines of comment.
3. **Left out on purpose:** the length of the pause, the check inside the case, every other case and every other test file.

### What is known and what is inferred

- Known: once every sixty seconds the shell copies itself again. The cases of this file run directly after the wait, so they do not reach that moment.
- Known: the check inside the case still accepts any child whose text contains the words. After the new wait that child is the sleep.

### What changes

- `tests/integration/reaper-live-tool-shell-real-tmux.test.ts`: the wait before the cases asks for a child whose command is `sleep 60` and nothing else.

### 1. Over-block

None: if the sleep never starts, the wait still ends with an error after ten seconds.

### 2. Under-block

None: every check of the cases stays.

### 3. Level-of-abstraction fit

In the wait itself. The program counts running shells as intended.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The wait looks twice: it counts the shells, then it looks for the sleep. A shell that starts a program first makes a copy of itself, and the copy then becomes the program. Until that moment the copy shows the text of the shell, with the words "sleep 60" in it. When the copy appears between the two looks, the old wait took it for the sleep.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: the cases start only when the sleep itself runs under the shell. The wider way, a longer pause in the shell, is out: the pause had not run out, the whole file took 0.34 seconds. Failure prevented: a red run for a change that is not the cause. Guard: a copy of the test in which the shell copies itself between the two looks of the wait, and the copy stays for two seconds, is red with the old wait and green with the new one.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** this file and its history, the kept results of the red run
- **Found:** one failure at this line
- **Differs:** an earlier change made this wait look for the state instead of pausing for a fixed time; this one makes it look for the right child.

### Constitution check

run once on 26 December at 09:06, completed, 113 standards, one point. The code did not change after it.
- **Verify the State, Not Its Symbol** (the text said "one child and that child is the sleep", the code asks only that the sleep is among the children): right about the text, and it is corrected. The state the cases need is that the sleep runs. This shell starts one program at a time and waits for it, so when the sleep runs, the copy it came from is gone.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code, by reading; it holds with the slowed copy red under the old wait and green under the new one. 2026-12-26.

## Member: The server works out the answer to a message sent to another agent before it writes it

- **Harm:** No product behavior is repaired in this member. The existing send handler writes directly to HTTP, which prevents another existing caller from reusing its result without imitating a response. This extraction makes the following reply-accounting repair independently reviewable.
- **Smallest change:** The existing handler returns a plain status and body. Its HTTP adapter writes that result. Existing callers continue through the same route. No response text or status changed.
- **Left out on purpose:** Admission, settlement, signature checking, reference interpretation, transport choice, retry rules, receipt enforcement, settings and user-facing words.

### Summary of the change

Source-only extraction of the existing send response writer. The shared handler returns a plain result; all send checks and effects remain in their original order. Tier 1.

### Decision-point inventory

Existing deterministic request validation, permissions, recipient checks, warm reply rights and transport decisions remain invariants implemented by the same code. No new decision.

### 1. Over-block

No additional refusal.

### 2. Under-block

No additional permission or settlement.

### 3. Level-of-abstraction fit

Simplest sound route: Return the result at the existing send-handler boundary; keep transport and authorization in that handler.

simplestRobustRoute: start with the same send request under the existing checks; end with one unchanged status and body. Existing input limits, reply waits, cancellation and finish rules remain the guards. No new timer, retry, limit or state is added.

### Framework generality

No framework difference. Claude Code, Codex CLI and Gemini CLI use the same server route.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing attribution, commitment and fork response decorations retain their order. Close and finish callbacks retain the actual HTTP response. The session-reply route remains unchanged.

### 6. External surfaces

Existing send HTTP status and JSON body, byte-for-byte unchanged for the compared outcomes.

### 7. Multi-machine posture

The same existing local and relay routes run on each machine. No new stored or replicated state. Team posture: existing ownership, visibility, sharing and action permissions remain unchanged. No new audience or team action is introduced.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Only the final response writer is separated. Source-only extraction: 114 lines added and 101 removed. No red run by plan; the same four exact comparisons are green on the old and new source. The broad caller run passed 657 unit, 352 integration and 117 lifecycle cases, none pending. A later test-only correction updates an older wiring assertion that expected the previous variable name; no source changed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new self-action, loop or stored state.

### Evidence pointers

tests/integration/threadline-send-result-parity.test.ts, tests/integration/threadline-reap-recovery-wiring.test.ts and the existing caller tests. Source-only extraction: 114 lines added and 101 removed. No red run by plan; the same four exact comparisons are green on the old and new source. The broad caller run passed 657 unit, 352 integration and 117 lifecycle cases, none pending. A later test-only correction updates an older wiring assertion that expected the previous variable name; no source changed.

### Seen before

- **Searched:** the existing send handler, its session-reply caller and their route tests.
- **Found:** both callers already enter this send route.
- **Extend:** return its existing result; retain the wrapper unchanged.

### Constitution check

Standards-Conformance Gate: ran once, checked true, 113 standards, 2 possible violations (team posture and simplestRobustRoute). The artifact now explicitly preserves team ownership, visibility, sharing and action permissions, and states the existing start, end and limit guards. No source change resulted. The recorded run was before these wording additions; no second run or zero-flags claim.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change. Code read whole on 26 December 2026, head ad5c98e0.
**Verdict:** PASS on the code, without a condition.

1. Every place that wrote an answer now returns the same status and the same body; the function can no longer write to the response, its type does not allow it.
2. The three additions to a finished answer (two advice lines and the refusal when a new thread was not honoured) run in the same order as before: the one added last runs first.
3. The claim on a reply is still released when the answer goes out with a status of 400 or more, and it uses the status after the additions, as before.
4. Nothing runs between an answer and its return, so no caller waits longer.
5. Four answers (sent, refused, stale reference, conflict) were compared exactly on the old and on the new source and are the same.

Tier 1. Runtime file: src/server/routes.ts. Test file: tests/integration/threadline-send-result-parity.test.ts, tests/integration/threadline-reap-recovery-wiring.test.ts and the existing caller tests.

- **Harm removed.** No product behavior is repaired in this member. The existing send handler writes directly to HTTP, which prevents another existing caller from reusing its result without imitating a response. This extraction makes the following reply-accounting repair independently reviewable.
- **Smallest change.** The existing handler returns a plain status and body. Its HTTP adapter writes that result. Existing callers continue through the same route. No response text or status changed.
- **Left out on purpose.** Admission, settlement, signature checking, reference interpretation, transport choice, retry rules, receipt enforcement, settings and user-facing words.
- **Over-block and under-block.** No decision boundary changes.
- **Failure.** Existing failures retain their status and sanitized body. The real response still owns close and finish callbacks.
- **Does the server wait?** No new wait, model call, timer or retry.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The same existing local and relay routes run on each machine. No new stored or replicated state. Team posture: existing ownership, visibility, sharing and action permissions remain unchanged. No new audience or team action is introduced.
- **External surfaces.** Existing send HTTP status and JSON body, byte-for-byte unchanged for the compared outcomes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the existing send handler, its session-reply caller and their route tests.
- **Found:** both callers already enter this send route.
- **Extend:** return its existing result; retain the wrapper unchanged.

### Constitution check

Standards-Conformance Gate: ran once, checked true, 113 standards, 2 possible violations (team posture and simplestRobustRoute). The artifact now explicitly preserves team ownership, visibility, sharing and action permissions, and states the existing start, end and limit guards. No source change resulted. The recorded run was before these wording additions; no second run or zero-flags claim.

### Framework generality

No framework difference. Claude Code, Codex CLI and Gemini CLI use the same server route.
