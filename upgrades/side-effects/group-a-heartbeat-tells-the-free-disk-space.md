# Side-Effects Review — Group: a heartbeat tells the free disk space, and two small things work as they look

**Version / slug:** `group-a-heartbeat-tells-the-free-disk-space`

**Change class:** correction — corrects: observed: on 25 December 2026 a machine still sent its heartbeat, but its separate disk readings had stopped, so nobody could see how full its disk was; on 25 December 2026, in a trial with made-up notices, the tiles read "1Unread notices" and "ReviewPush choices" on grey blocks; on 19 December 2026 a report said that the helper stopped with "cannot resolve port" on a default installation, before it asked for anything (fb-940af839) — surface: the load report of a machine (GET /pool, loadReport) and the page Notifications and the script secret-drop-retrieve.mjs, run by an agent

1. **Harm, one per member:** (1) On 25 December 2026 the separate disk readings of a machine stopped while its heartbeat still arrived. Nobody could see how full its disk was, although the machine was heard from all the time. The report in the heartbeat has memory, swap, processor and sessions, and had nothing about the disk. (2) On the Notifications page a number and its label ran together, "1Unread notices", and the buttons were plain grey blocks. Seen in Chrome on 25 December 2026; nobody has reported it. (3) A default installation has no port in its settings; the server then listens on 4040. The helper that fetches a dropped secret did not know that and stopped with "cannot resolve port", so the agent could not fetch what a person had just handed over. One report, 19 December 2026.
2. **Smallest change:** (1) The load report that goes with every heartbeat carries two more numbers, the free and the total space of the disk with the agent home. They are empty when the disk cannot be read. A reading may take three seconds, and never two run at once. (2) Nineteen lines in the style file, for this page only. The number stands over its label, and the buttons look like the other quiet buttons. (3) If the settings can be read and name no port, the helper asks 4040, as the server does.
3. **Left out:** (1) the verdict of the report, all limits, alarms, routes, permissions and pages, how often a sample is taken, and the disk page, which keeps its own reading. (2) what the page says and does, the order of its parts, every other page, and the outline that shows where the keyboard is. (3) INSTAR_PORT, which goes first; a port in the settings; the stop when the settings cannot be read or the port is empty; what is printed and when a submission is used up.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The load report of a machine carries the free and the total space of its disk | group-a-heartbeat-tells-the-free-disk-space.md | upgrades/side-effects/a-heartbeat-tells-the-free-disk-space.eli16.md |
| On Notifications a number stands over its label, and the buttons look like the rest | group-a-heartbeat-tells-the-free-disk-space.md | upgrades/side-effects/a-heartbeat-tells-the-free-disk-space.eli16.md |
| Settings without a port mean 4040, as in the server | group-a-heartbeat-tells-the-free-disk-space.md | upgrades/side-effects/a-heartbeat-tells-the-free-disk-space.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** 
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. 
6. **External surfaces:** two more numbers in the load report of a machine; a machine without this change ignores them.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No data migration. A machine without this change ignores the two new numbers; an update writes the helper script anew.

## Framework generality

The load report is made by the server and is the same for claude-code, codex-cli and gemini-cli; the page and the helper script do not depend on the program that runs in a session either.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The heartbeat: without the repair 38 of 46 cases of the two test files pass and exactly the eight planned ones fail; with it all 617 cases of the 36 named files pass (513 unit, 68 integration, 36 end to end), none skipped.
- The look of Notifications: without the repair 1 of 3 cases of the test file passes and exactly the two planned ones fail; with it all 176 cases of the 10 named files pass (165 unit, 5 integration, 6 end to end), none skipped.
- The helper for dropped secrets: without the repair 5 of 6 cases of the test file pass and exactly the planned one fails; with it all 222 cases of the 10 named files pass (222 unit), none skipped.

## 6b. Operator-surface quality

Another look for the tiles and buttons of one page, with the same words. No new button.

## 6c. Delight the user

A number and its label are told apart at a glance. The pictures show the page Notifications with made-up notices at 390 and 1280 pixels width.

Before: upgrades/side-effects/shots/the-notification-tiles-have-their-look/before-both-390.png
After: upgrades/side-effects/shots/the-notification-tiles-have-their-look/after-both-390.png
Before: upgrades/side-effects/shots/the-notification-tiles-have-their-look/before-both-1280.png
After: upgrades/side-effects/shots/the-notification-tiles-have-their-look/after-both-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. The disk is read with every sample that is taken anyway; a reading that hangs is given up after three seconds, and never two run at once.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the heartbeat, one for the look of Notifications, with one possible point that is answered in its text, one for the helper for dropped secrets, with one possible point that is answered in its text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes):** upgrades/side-effects/shots/the-notification-tiles-have-their-look/before-both-390.png and upgrades/side-effects/shots/the-notification-tiles-have-their-look/before-both-1280.png show "1Unread notices" and "ReviewPush choices" on grey blocks, upgrades/side-effects/shots/the-notification-tiles-have-their-look/after-both-390.png and upgrades/side-effects/shots/the-notification-tiles-have-their-look/after-both-1280.png show the number over its label and quiet buttons.

## Member: Every heartbeat says how full the disk is

- **Harm:** on 25 December 2026 the separate disk readings of a machine stopped while its heartbeat still arrived. Nobody could see how full its disk was, although the machine was heard from all the time. The report in the heartbeat has memory, swap, processor and sessions, and nothing about the disk. Seen and reported by the project that looks after disk space.
- **Smallest change:** the load report that goes with every heartbeat carries two more numbers: the free and the total space of the disk with the agent home.
- **Left out on purpose:** the verdict of the report, all limits, alarms, routes, permissions and pages, how often a sample is taken, and the disk page, which keeps its own reading.

### Summary of the change

MachineLoadSampler reads the disk of agentHome with statfs beside memory and swap: bavail and blocks, each times bsize. diskSample() gives null after three seconds and opens no further reading while one is still open. clampLoadReport checks both numbers on receipt. src/commands/server.ts gives the agent home at both places that build the sampler. Tier 1.

### Decision-point inventory

None. No verdict, alarm or route uses the numbers.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A reading that hangs occupies one worker of the program until it ends, never more than one. The number is the plain free space; on a Mac the system could free some more when it has to.

### 3. Level-of-abstraction fit

Simplest sound route: the sampler, because it already reads the other numbers of the machine and sends them with the heartbeat.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The report is about the machine.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The numbers are read in GET /pool under loadReport. The disk page keeps its own reading. A late answer of a reading that hung is not used; the next sample reads again.

### 6. External surfaces

Two optional numbers in the load report, readable in GET /pool. No new route, no setting and no stored data.

### 7. Multi-machine posture

Each machine reads its own disk and sends the two numbers with its heartbeat; nothing asks another machine. A machine with an older version leaves them out, and the receiver leaves them out too instead of guessing.

### 8. Rollback cost

Revert the commit. Nothing is stored, and a receiver without the change ignores the two numbers.

### Conclusion

As long as a machine is heard from, it says how full its disk is. On 25 December 2026, outside the test runner: the real reading took about one millisecond and gave the total the system gives. With a made-up reading that never ends, the start went on after 3001 milliseconds with the rest of the report, and the next sample did not wait at all.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The reading runs inside the existing sample and starts nothing that repeats by itself.

### Evidence pointers

tests/unit/machine-load-report.test.ts, tests/e2e/machine-load-report-lifecycle.test.ts. On 25 December 2026, outside the test runner: the real reading took about one millisecond and gave the total the system gives. With a made-up reading that never ends, the start went on after 3001 milliseconds with the rest of the report, and the next sample did not wait at all.

### Seen before

- **Searched:** the load report, both places that build it, the place that receives it, the existing disk reading, open changes and changes not yet landed in the same files.
- **Found:** the report already carries optional numbers that older machines leave out, such as swap. The two new ones follow that pattern.
- **Differs:** the existing disk reading also looks for what can be cleaned up and runs far less often. This is one plain number beside the others.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

A run a minute earlier, before one quoted line of code was replaced, gave the same point.

- **Judgment Within Floors.** The limit of three seconds decides nothing about a person, a message or a piece of work, and it refuses nothing. It says how long one sample waits for one number. The outer reason is the start of the server, which waits for the first sample: without a limit, a disk that never answers would keep the whole server from starting. A slow but healthy disk is not rejected: that one sample says "unknown", which is true, and the next sample reads again. Three seconds is what two of the readings beside it already have. One open reading at a time is needed because a reading that hangs can not be stopped, and each further one would occupy one more worker of the program. No judgment by a model could answer sooner than the next sample does.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change. Increasing Throughput, which gave the order, read it too.

**Verdict:** pass on the code, by reading, on 25 December 2026.

1. The figure is the right one: what the agent may write, measured on the disk with the agent home. A true 0 stays 0, unreadable is null, and an older report stays without the numbers.
2. A reading that hangs is handled properly: three seconds at most, then null; while one is open no second one starts, and its late numbers are not used. The start of the server waits no longer than before for the readings beside it.
3. The receiver checks both numbers, and the only place that takes in a report from another machine goes through that check.
4. No verdict, alarm or route uses them, and the case with the full disk proves it. Both places in the server give the agent home, and a case holds that for later ones.

Tier 1. Runtime file: src/core/machineLoadReport.ts, src/commands/server.ts. Test file: tests/unit/machine-load-report.test.ts, tests/e2e/machine-load-report-lifecycle.test.ts.

- **Harm removed.** On 25 December 2026 the separate disk readings of a machine stopped while its heartbeat still arrived. Nobody could see how full its disk was, although the machine was heard from all the time. The report in the heartbeat has memory, swap, processor and sessions, and nothing about the disk. Seen and reported by the project that looks after disk space.
- **Smallest change.** The load report that goes with every heartbeat carries two more numbers: the free and the total space of the disk with the agent home.
- **Left out on purpose.** The verdict of the report, all limits, alarms, routes, permissions and pages, how often a sample is taken, and the disk page, which keeps its own reading.
- **Over-block and under-block.** None. The numbers are shown and decide nothing.
- **Failure.** If the reading fails or gives something that makes no sense, both numbers can be null, and the rest of the report is as before.
- **Does the server wait?** The first sample is awaited at the start of the server. The new reading has three seconds, as the readings of the system beside it have, and then counts as unknown.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own disk and sends the two numbers with its heartbeat; nothing asks another machine. A machine with an older version leaves them out, and the receiver leaves them out too instead of guessing.
- **External surfaces.** Two optional numbers in the load report, readable in GET /pool. No new route, no setting and no stored data.
- **Rollback.** Revert the commit. Nothing is stored, and a receiver without the change ignores the two numbers.

### Seen before

- **Searched:** the load report, both places that build it, the place that receives it, the existing disk reading, open changes and changes not yet landed in the same files.
- **Found:** the report already carries optional numbers that older machines leave out, such as swap. The two new ones follow that pattern.
- **Differs:** the existing disk reading also looks for what can be cleaned up and runs far less often. This is one plain number beside the others.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

A run a minute earlier, before one quoted line of code was replaced, gave the same point.

- **Judgment Within Floors.** The limit of three seconds decides nothing about a person, a message or a piece of work, and it refuses nothing. It says how long one sample waits for one number. The outer reason is the start of the server, which waits for the first sample: without a limit, a disk that never answers would keep the whole server from starting. A slow but healthy disk is not rejected: that one sample says "unknown", which is true, and the next sample reads again. Three seconds is what two of the readings beside it already have. One open reading at a time is needed because a reading that hangs can not be stopped, and each further one would occupy one more worker of the program. No judgment by a model could answer sooner than the next sample does.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The report is about the machine.

## Member: The notification tiles have their look

- **Harm:** on the Notifications page a number and its label ran together, "1Unread notices", and the buttons were plain grey blocks. Seen in Chrome on 25 December 2026. Nobody has reported it.
- **Smallest change:** nineteen lines in the style file, for this page only. The number stands over its label, and the buttons look like the other quiet buttons.
- **Left out on purpose:** what the page says and does, the order of its parts, every other page, and the outline that shows where the keyboard is.

### Summary of the change

console.css gets rules for the names that dashboard/glance.js brings, all under .notifications-page. Tier 1, the lightest of the review levels: one style file, undone by a revert.

### Decision-point inventory

None. A style decides nothing.

### 1. Over-block

None known; a style file refuses nothing.

### 2. Under-block

None known.

### 3. Level-of-abstraction fit

Simplest sound route: the style file of the page that uses these names. The shared overview and the old dashboard stay as they are.

### Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The waiting change 1122 works on the script of the same page and not on the style file. Both orders work.

### 6. External surfaces

The page Notifications in the dashboard. No route, script, text or stored data changes.

### 6b. Operator-surface quality

No control is moved, added or renamed. Tiles and buttons are at least 44 pixels high, and the outline for the keyboard shows on all of them. No raw values or ids are added. At 320 and 390 pixels nothing runs off the side.

### 6c. Delight the user

You read the number first and then what it counts.

1. Clear visual hierarchy: the large number, then its label.
2. One obvious next action: "Mark read" on the notice, as before.
3. Calm spacing and type: the spaces and colours of the dashboard, no new ones.
4. No internal ids or raw formatting: the words are the same as before.
5. Polish matched across surfaces: one page serves phone and computer.

The pictures show the page with the old and the new style file and made-up notices, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

Both tiles, a notice and the buttons. Phone

- Before: upgrades/side-effects/shots/the-notification-tiles-have-their-look/before-both-390.png

![Before: Both tiles, a notice and the buttons. Phone](shots/the-notification-tiles-have-their-look/before-both-390.png)

- After: upgrades/side-effects/shots/the-notification-tiles-have-their-look/after-both-390.png

![After: Both tiles, a notice and the buttons. Phone](shots/the-notification-tiles-have-their-look/after-both-390.png)

Both tiles, a notice and the buttons. Computer

- Before: upgrades/side-effects/shots/the-notification-tiles-have-their-look/before-both-1280.png

![Before: Both tiles, a notice and the buttons. Computer](shots/the-notification-tiles-have-their-look/before-both-1280.png)

- After: upgrades/side-effects/shots/the-notification-tiles-have-their-look/after-both-1280.png

![After: Both tiles, a notice and the buttons. Computer](shots/the-notification-tiles-have-their-look/after-both-1280.png)

### 7. Multi-machine posture

No state. The style file is the same on every machine.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

Number and label can be told apart, and nothing outside the page changes. The shipped page with the old and the new style file in Chrome on 25 December 2026, made-up notices, at 320, 390 and 1280 pixels. Number and label: before on one line with no space between them; after, the label 4 pixels under the number. Two tiles: side by side at 390 and 1280, under each other at 320. A number of 14 digits wraps inside its tile. Height of a tile: 29 pixels before, 80 after. "Older notices" touched the card above it; now 12 pixels lie between them. The outline for the keyboard shows on every tile and button, before and after. A tile that stands alone was tried together with the waiting change 1122, which makes that possible. The page is drawn by dashboard/console/console.js:878.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/console-notifications-style.test.ts. The shipped page with the old and the new style file in Chrome on 25 December 2026, made-up notices, at 320, 390 and 1280 pixels. Number and label: before on one line with no space between them; after, the label 4 pixels under the number. Two tiles: side by side at 390 and 1280, under each other at 320. A number of 14 digits wraps inside its tile. Height of a tile: 29 pixels before, 80 after. "Older notices" touched the card above it; now 12 pixels lie between them. The outline for the keyboard shows on every tile and button, before and after. A tile that stands alone was tried together with the waiting change 1122, which makes that possible. The page is drawn by dashboard/console/console.js:878.

### Seen before

- **Searched:** the style file of the new dashboard, the shared overview, all pages that use it, open pull requests and waiting changes.
- **Found:** the shared overview brings its own names, but their style stands only in the old dashboard.
- **Differs:** only Notifications uses these tiles in the new dashboard, so the rules hold for this page alone. Existing colours and spaces are used.

### Constitution check

One completed run, 112 standards, one possible point, right and answered here; the code stays.

- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page with the old and the new style file and made-up notices at three widths. The page as installed was not part of that. A look at the page on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at 739897a2 and opened all four pictures. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. Every new rule begins with `.notifications-page`, so nothing outside the page can match. Colours, spaces and corners are existing names; three sizes in pixels are its own.
2. The part that opens under a tile stays hidden until it is opened: the new rules give it only a margin.
3. No rule takes away the focus outline.
4. Buttons keep 44 pixels, tiles are at least 76 high, and nothing is wider than the screen at 320, 390 and 1280.
5. Every test that names the style file is in the run lists.

**Pictures reviewed (No Security Stalls):** before-both-390.png, after-both-390.png, before-both-1280.png and after-both-1280.png. All four were opened by the reviewer.

Tier 1. Runtime file: dashboard/console/console.css. Test file: tests/unit/console-notifications-style.test.ts.

- **Harm removed.** On the Notifications page a number and its label ran together, "1Unread notices", and the buttons were plain grey blocks. Seen in Chrome on 25 December 2026. Nobody has reported it.
- **Smallest change.** Nineteen lines in the style file, for this page only. The number stands over its label, and the buttons look like the other quiet buttons.
- **Left out on purpose.** What the page says and does, the order of its parts, every other page, and the outline that shows where the keyboard is.
- **Over-block and under-block.** Over-block: none known; a style file refuses nothing. Under-block: none known.
- **Failure.** If the style file cannot be loaded, the page looks as before and still works.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The style file is the same on every machine.
- **External surfaces.** The page Notifications in the dashboard. No route, script, text or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the style file of the new dashboard, the shared overview, all pages that use it, open pull requests and waiting changes.
- **Found:** the shared overview brings its own names, but their style stands only in the old dashboard.
- **Differs:** only Notifications uses these tiles in the new dashboard, so the rules hold for this page alone. Existing colours and spaces are used.

### Constitution check

One completed run, 112 standards, one possible point, right and answered here; the code stays.

- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page with the old and the new style file and made-up notices at three widths. The page as installed was not part of that. A look at the page on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

## Member: The Secret Drop helper knows the default port

- **Harm:** a default installation has no port in its settings; the server then listens on 4040. The helper that fetches a dropped secret did not know that. It stopped with "cannot resolve port", so the agent could not fetch what a person had just handed over. One report, 19 December 2026.
- **Smallest change:** if the settings can be read and name no port, the helper asks 4040, as the server does.
- **Left out on purpose:** INSTAR_PORT, which goes first; a port in the settings; the stop when the settings cannot be read or the port is empty; what is printed and when a submission is used up.

### Summary of the change

secret-drop-retrieve.mjs takes 4040 when a readable config has no port. The list of reviewed scripts gets the new checksum and the reason. Tier 1, the lightest of the review levels: one default, undone by a revert.

### Decision-point inventory

None new. The helper still refuses in the same cases, except for settings without a port.

### 1. Over-block

An empty port or unreadable settings still stop the helper, on purpose.

### 2. Under-block

A wrong port in the settings is asked as it stands, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the one place where the helper reads the settings.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The update writes the helper anew on every installation (PostUpdateMigrator.ts:3585), so old installations get it without a migration.

### 6. External surfaces

No page. A helper program that agents run on their own machine. What it prints does not change.

### 7. Multi-machine posture

No state. Each machine's helper asks its own server.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The helper and the server agree on the port of a default installation. The helper of both versions, started by hand on 25 December 2026 in a made-up folder, with the request replaced inside it. No port in the settings: before, it stops; after, it asks 4040. A port in the settings: the same in both. Settings that are not JSON, and an empty port: both stop and ask nothing.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/secret-drop-retrieve-port.test.ts. The helper of both versions, started by hand on 25 December 2026 in a made-up folder, with the request replaced inside it. No port in the settings: before, it stops; after, it asks 4040. A port in the settings: the same in both. Settings that are not JSON, and an empty port: both stop and ask nothing.

### Seen before

- **Searched:** the helper, the server's own settings, the step that installs the helper, the tests, open pull requests and waiting changes.
- **Found:** the server falls back to 4040 in src/core/Config.ts; the helper had no fallback.
- **Differs:** the helper uses the same number and the same rule, "only when it is not there". The sister helper that reads stored secrets is not touched.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Was the fault seen and the repair proven on the real way?** The fault was reported once, on 19 December 2026 (fb-940af839). It was made again on 25 December 2026 with the shipped helper as a program of its own: a config without a port stops it before it asks. The changed helper then asks port 4040. The request itself was replaced, because a real one would need a real secret. The first real use on a default installation is therefore still owed, and is written down as such.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 6a3b81ab on 25 December 2026. Claude Builder One wrote the code, the test and this record.

**Verdict:** PASS on the code

1. The default stands inside the successful read of the settings, the same rule as in Config.ts. INSTAR_PORT goes first. Unreadable settings, an empty port and 0 stay errors that ask nothing.
2. The checksum in the list of reviewed scripts is the one of the new file, computed again by the reader, and its reason says what was looked at.
3. The test runs the helper as a program of its own in a made-up folder. The request is replaced, no real submission and no real value is touched, and no value is printed.
4. Every update writes the helper anew, so existing agents get it.

Tier 1. Runtime file: src/templates/scripts/secret-drop-retrieve.mjs, scripts/blocking-decision-surfaces-baseline.json. Test file: tests/unit/secret-drop-retrieve-port.test.ts.

- **Harm removed.** A default installation has no port in its settings; the server then listens on 4040. The helper that fetches a dropped secret did not know that. It stopped with "cannot resolve port", so the agent could not fetch what a person had just handed over. One report, 19 December 2026.
- **Smallest change.** If the settings can be read and name no port, the helper asks 4040, as the server does.
- **Left out on purpose.** INSTAR_PORT, which goes first; a port in the settings; the stop when the settings cannot be read or the port is empty; what is printed and when a submission is used up.
- **Over-block and under-block.** Over-block: an empty or broken port still stops the helper, on purpose. Under-block: a wrong port in the settings is asked as it stands, as before.
- **Failure.** If nothing answers on the port, the request fails, as with any port before. No secret is used up by that.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. Each machine's helper asks its own server.
- **External surfaces.** No page. A helper program that agents run on their own machine. What it prints does not change.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the helper, the server's own settings, the step that installs the helper, the tests, open pull requests and waiting changes.
- **Found:** the server falls back to 4040 in src/core/Config.ts; the helper had no fallback.
- **Differs:** the helper uses the same number and the same rule, "only when it is not there". The sister helper that reads stored secrets is not touched.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Was the fault seen and the repair proven on the real way?** The fault was reported once, on 19 December 2026 (fb-940af839). It was made again on 25 December 2026 with the shipped helper as a program of its own: a config without a port stops it before it asks. The changed helper then asks port 4040. The request itself was replaced, because a real one would need a real secret. The first real use on a default installation is therefore still owed, and is written down as such.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.
