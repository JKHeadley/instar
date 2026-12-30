# Side-Effects Review — Group: a notice about a fault leads to its place, and a computer shows what fills it

**Version / slug:** `group-fault-notices-lead-to-their-place`

**Change class:** capability — ladder: not applicable: the notices only gain a link to their place, the page shows figures the server already offers, and no switch is added

1. **Harm, one per member:** (1) A notice that something is wrong said what, but not where. The person had to look for the computer or the conversation. (2) The notice about a full disk is short now, so the page it opens has to say what fills the disk. Before, that stood only in a reading for the agent, and a person had to ask for it.
2. **Smallest change:** (1) Each of the five fixed texts carries one link: the notice about a disk opens the page of that computer, the other four open their conversation or the message. The notice about a disk is shorter, and the page shows the storage first. LIVE: on with the installation. (2) The storage row of the page opens and shows up to five bars, when they were measured, what could not be measured, and what was cleared last. A folder whose measuring ran out of time keeps its last known size. LIVE: on with the installation.
3. **Left out:** (1) No new kind of notice, no new check of messages and no new setting. (2) No new measurement, no new route and no button to clear something.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A notice about a fault opens the place it speaks of | group-fault-notices-lead-to-their-place.md | upgrades/side-effects/fault-notices-lead-to-their-place.eli16.md |
| The page of a computer shows what uses its space | group-fault-notices-lead-to-their-place.md | upgrades/side-effects/fault-notices-lead-to-their-place.eli16.md |

In `dashboard/console/machines.js` S2314 adds the row "Storage"; S2405 makes that row open. In `src/monitoring/DiskSteward.ts` S2314 holds the three steps of a shortage; S2405 passes on the last known size of a folder. In `tests/unit/console-machines.test.ts` each brings its own cases; none is removed. In `tests/unit/diskSteward.test.ts` each brings its own cases; none is removed. S2405 stands on S2314. The joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** the notice about a full disk is short now, and the page it opens says what fills the disk, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S2405 opens the row that S2314 adds. Without S2405 the shorter notice would lead to a page that does not say what fills the disk.
- **Which setting removes it?** For the notices about a fault a revert does. For the storage row a revert does.

## Side-effects questions

1. **Over-block:** A second time full is told again only after a whole day with enough room; the page shows the state at every moment. A folder with an unusual name appears under a general word; that hides a name now and then, but never an amount.
2. **Under-block:** Without a public address of the dashboard, or in the general topic of a group, a notice goes out without a link. A computer that never ran low has no reading of what takes its space, and the page says so.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A link opens only pages the person may open anyway, and nothing is deleted that was not deleted before. The storage row clears nothing, and it belongs to the access of the owner, as the reading does today. See docs/signal-vs-authority.md.
5. **Interactions:** S2405 opens the row that S2314 adds. Without S2405 the shorter notice would lead to a page that does not say what fills the disk. The computer that is awake posts for all of them, and the link names the computer the notice is about. A missing link never holds a notice back. It opens the storage row that S2314 adds and changes no other row. The times of the measurements stay as they are.
6. **External surfaces:** Five notices in Telegram, one row on the page of a computer, and one paragraph in the notes an agent reads about disk space; The storage row on the page of a computer in the dashboard.
7. **Multi-machine posture:** The computer that is awake posts for all, and the link names the computer the notice is about; the page says "no reading" for one that does not answer. The storage row shows the computer that was tapped, with figures from that computer; one that did not answer has no reading.
8. **Rollback cost:** revert the commit, or one member's files. A revert brings the old texts of the notices back, and the kept state of the disks is read as before. A revert brings the plain storage row back; nothing was stored for it.

## Framework generality

A session that is quiet or lost its connection may run any framework; the notice speaks of its conversation only. The storage row reads the disk of a computer, whichever program answers in its conversations.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The notices about a fault: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 148 of 161 cases of the eight test files pass and exactly thirteen fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52629132551 and 52619008617) and a Linux machine and the Mac mini and the MacBook Pro on 29 December 2026: all 37900 cases of the 1851 named files pass (30529 unit, 4895 integration, 2476 end to end), none skipped.
- The storage row: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 94 of 98 cases of the two test files pass and exactly four fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52629132551) and the Mac mini and the MacBook Pro on 29 December 2026: all 506 cases of the 26 named files pass (436 unit, 33 integration, 37 end to end), none skipped.

## 6b. Operator-surface quality

Notices in Telegram and the page of a computer. The storage row on the page of a computer.

## 6c. Delight the user

One tap leads from the notice to the place, and there the largest folders stand as bars.

The pictures come from a real browser with invented content.

The page of a computer, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/before-390.png
- After: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/after-390.png
- Before: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/before-1280.png
- After: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/after-1280.png

The opened storage row on the page of a computer, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/before-390.png
- After: upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/after-390.png
- Before: upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/before-1280.png
- After: upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The notices about a fault add no loop or timer, and one shortage gets at most three of them. The storage row adds no loop, timer or measurement.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The server knew the computer and the conversation of each notice, but did not say them. The server measured what fills a disk already, but the page did not show it.

## Constitution check

Checked for each change by 29 December 2026 (one check for the notices about a fault; one check for the storage row), every run completed; every point is answered in the member's record: One completed check for the notices about a fault against 113 standards with five points, all answered in its record, One completed check for the page that shows what uses the space against 113 standards with four points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/before-390.png, upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/after-390.png, upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/before-1280.png, upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/after-1280.png, upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/before-390.png, upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/after-390.png, upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/before-1280.png, upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/after-1280.png. Before, the page of the computer begins with the row "State" and says nothing about its disk. Now the first row is "Storage" with "125 GB of 500 GB free (25%); 9.0 GB cleared 2 h ago". Every other row stands as before, at both widths. Before, the row "Storage" is one line with "125 GB of 500 GB free (25%)". Now it opens under the same line and shows "Measured 4 h ago.", five bars from "Projects folder" with 92 GB down to "Sketches folder" with 16 GB, then "Not fully measured: Maple, at least 75 GB", what was not opened, and what was cleared 2 h ago. The rows "State", "Last evidence" and "Load" follow below, at both widths.

## Member: A notice about a fault leads straight to its place

- **Harm:** a notice that something is wrong said what, but not where. Almost every notice about a fault carried no link. The person had to look for the computer or the conversation.
- **Smallest change:** one link in each of the five texts: the notice about a disk opens the page of that computer, the other four open their conversation or the message. The notice about a disk is also shorter, and the page it opens says how much space there is.
- **Left out on purpose:** no new kind of notice, no new check of messages, no new setting. What uses the most space on a computer is the next change, S2405.

### Summary of the change

messageLinks.ts gets one small function that adds the address of a conversation or a message to a notice and gives the text back unchanged when it cannot. The disk notice gets its short words and the address of the page of the computer. The disk watcher no longer tells the stage in between. machines.js reads the storage of every computer and shows it first.

### Decision-point inventory

Which page or conversation a notice opens, and when a shortage is told.

### 1. Over-block

The stage between low and full is no longer told. It stays in the record, and the cleaning becomes more frequent there.

### 2. Under-block

A notice whose place has no address goes out without a link, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the place where a notice is written knows what it speaks of. A check of finished messages would have to guess it.

### Framework generality

A session that is quiet or has lost its connection may run any framework. The notice speaks of its conversation only.

### 4. Signal and authority

It gives no new authority. Links open pages the person may open anyway, and nothing is deleted that was not deleted before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The rule about quiet hours and the choice which notices are pushed stay as they are. The late promise keeps one text for its reservation, its proof of origin and its delivery.

### 6. External surfaces

Five notices in Telegram, one row on the page of a computer, and one paragraph in the notes an agent reads about disk space.

### 6b. Operator-surface quality

The page of a computer gets one row, “Storage”, as the first row under “How it’s doing”. It says how much is free, what was cleared in the last day, and whether uploads are refused. Nothing is decided there. Agent proposes, operator approves: this change asks for no approval and touches none.

### 6c. Delight the user

A person who gets a notice about a full disk taps it and stands on the page of exactly that computer, with the answer in the first row.

1. Clear visual hierarchy: storage comes first, because the notice was about it.
2. One obvious next action: none is needed, and the notice says so.
3. Calm spacing and type: the row looks like the rows around it.
4. No internal ids or raw formatting: the computer is shown by its name, and the amounts are in GB.
5. On a phone the row wraps inside its column.

The pictures show invented computers.

The page of a computer. Phone

- Before: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/before-390.png

![Before: The page of a computer. Phone](shots/a-fault-notice-leads-to-its-place/before-390.png)

- After: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/after-390.png

![After: The page of a computer. Phone](shots/a-fault-notice-leads-to-its-place/after-390.png)

The page of a computer. Computer

- Before: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/before-1280.png

![Before: The page of a computer. Computer](shots/a-fault-notice-leads-to-its-place/before-1280.png)

- After: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/after-1280.png

![After: The page of a computer. Computer](shots/a-fault-notice-leads-to-its-place/after-1280.png)

### 7. Multi-machine posture

The computer that is awake posts for all of them, and the link names the computer the notice is about. The page reads every computer through the existing route; one that does not answer has no reading.

### 8. Rollback cost

Reverting the commit brings the old texts back. The kept state is read as before.

### Conclusion

A notice about a fault now carries the way to its place, and it still goes out when there is none. To be looked at one week after the installation: how many notices about a fault went out, and how many of them carried a link.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. What was told about a shortage is kept in the state of the computer, so a restart repeats nothing, and the end of a shortage closes it.

### Evidence pointers

tests/unit/message-links.test.ts, tests/unit/diskSteward.test.ts, tests/unit/diskStewardPoster.test.ts, tests/unit/diskSteward-wholeDisk.test.ts, tests/unit/console-machines.test.ts, tests/unit/PostUpdateMigrator-diskSteward.test.ts, tests/integration/silently-stopped-trio-wiring.test.ts, tests/e2e/overdue-promise-follow-through-alive.test.ts. To be looked at one week after the installation: how many notices about a fault went out, and how many of them carried a link.

### Seen before

- **Disk space:** the notice opens the page of that computer. When the dashboard has no public address at that moment, it goes out without a link.
- **Shorter words:** the name of the computer, the free and the total space in GB, whether files can still be uploaded, and whether space is being cleared. Everything else stands on the page.
- **At most three notices for one shortage:** when it begins, when the disk is full, when it is over. At the stage in between only the cleaning becomes more frequent.
- **Full a second time** is told again only after one whole day with enough room for uploads.
- **Connection lost, session quiet, message without an answer, promise past its time:** each opens its own conversation; the one about a message opens that message.
- **On the page of a computer** the first row says how much is free. Without a reading it says “no reading”, never zero, and a failed read never empties the page.
- **Limit:** a notice about a late promise that Telegram had taken before the update, but that was not yet marked as sent, may have its repeats refused, because the text has changed. After five tries it can be marked as undelivered although it arrived once.
- **Limit:** the general topic of a group has no address of its own, so a notice about it goes out without a link.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named five points. All are answered here.

- **A warning without a path.** The change gives a path to notices that had none. Where no address exists, because the dashboard has no public address or the group topic has none, the notice still names the computer or stands in its conversation. Holding it back would be worse.
- **Three notices for one shortage.** One shortage could fill a conversation with the same text. Three are enough: it begins, the disk is full, it is over. A disk that fills quickly is not hidden: the notice that it is full is never delayed, also not by an earlier one that is still waiting to be sent.
- **A whole day before “full” is told again.** The day is the rule of the shortage itself: ups and downs within a day belong to one shortage. The page of the computer shows the state at every moment, and a refused upload says so itself.
- **Undelivered after five tries.** Right, and named openly as a limit. It can touch only a late promise that was on its way while the update was installed. How often the sending is repeated is not changed here.
- **Who may see it.** The page and its reading belong to the access of the owner, as today. Team members reach the agent through conversations. A link opens nothing for a person who may not open it already.

### Second-pass review

**Reviewer:** Claude Builder Four, not the author

**Verdict:** CODE PASS on 29 December 2026, read on 0d9e331a67bf088702b2c719c9240d9ae83602fe, and again on b9866a9e62debacdf532afcf092c53da434a43a9 and face5a5478db26e29652117f8ba52060239913ac, and carried over to 870686bdb7819bab648562e04ea7c0221705048e. The sealed head d57bca277f30b6971368d54d03b0313a2d35cd5c differs from it only in the design document: two landed changes entered as related work, and its stamp renewed.

1. The first head that passed did not build: two type errors in the function that adds a link. The repair names the two chat numbers instead of taking “the rest”. The behaviour is the same, and a missing number still ends in “no link”, never in a wrong one.
2. The last head differs only in two overview pages. They say now what the change does: three notices for one shortage, only more frequent cleaning at the stage in between, “full” a second time only after a day with room for uploads, and a notice without a link when the page has no public address.
3. The words of the notices were read by the session that looks after what reaches the owner, and passed on 29 December 2026.
4. This is a reading of the code. The test runs are listed apart.
5. The pictures have a reviewer of their own: Claude Builder Four, who did not write the change. All four were **opened by the reviewer** on 29 December 2026. Before, the page of a computer began with its state; now its first row is Storage, with the free space and the last clearing. At 390 and at 1280 pixels no text is cut off or covered. All names and figures in them are invented. The pictures do not show the notice itself with its link.
- Before: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/before-390.png
- After: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/after-390.png
- Before: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/before-1280.png
- After: upgrades/side-effects/shots/a-fault-notice-leads-to-its-place/after-1280.png

The change was laid on 609a513e because pull request 5672 had added a last argument to the same call. The reader compared every own line: only this one call differs, and the argument order is right. Each try has its own number and the number does not depend on the text, so one number can not go out with two texts.

Tier 1. Runtime file: src/core/messageLinks.ts, src/monitoring/DiskStewardPoster.ts, src/monitoring/DiskSteward.ts, src/monitoring/diskSteward/wiring.ts, src/monitoring/ActiveWorkSilenceSentinel.ts, src/monitoring/sentinelWiring.ts, src/commands/server.ts, src/server/routes.ts, src/core/PostUpdateMigrator.ts, dashboard/console/machines.js. Test file: tests/unit/message-links.test.ts, tests/unit/diskSteward.test.ts, tests/unit/diskStewardPoster.test.ts, tests/unit/diskSteward-wholeDisk.test.ts, tests/unit/console-machines.test.ts, tests/unit/PostUpdateMigrator-diskSteward.test.ts, tests/integration/silently-stopped-trio-wiring.test.ts, tests/e2e/overdue-promise-follow-through-alive.test.ts.

- **Harm removed.** A notice that something is wrong said what, but not where. Almost every notice about a fault carried no link. The person had to look for the computer or the conversation.
- **Smallest change.** One link in each of the five texts: the notice about a disk opens the page of that computer, the other four open their conversation or the message. The notice about a disk is also shorter, and the page it opens says how much space there is.
- **Left out on purpose.** No new kind of notice, no new check of messages, no new setting. What uses the most space on a computer is the next change, S2405.
- **Over-block and under-block.** Over-block and under-block: which notices go out, and with which link.
- **Failure.** If a link cannot be built, the notice goes out as before. If the disk reading fails, the row says “no reading” and the rest of the page stands.
- **Does the server wait?** Nobody waits. Links are built from what the server already knows, and a missing link never holds a notice back.
- **Layer and authority.** It gives no new authority. Links open pages the person may open anyway, and nothing is deleted that was not deleted before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that is awake posts for all of them, and the link names the computer the notice is about. The page reads every computer through the existing route; one that does not answer has no reading.
- **External surfaces.** Five notices in Telegram, one row on the page of a computer, and one paragraph in the notes an agent reads about disk space.
- **Rollback.** Reverting the commit brings the old texts back. The kept state is read as before.
- LIVE: on with the installation

### Seen before

- **Disk space:** the notice opens the page of that computer. When the dashboard has no public address at that moment, it goes out without a link.
- **Shorter words:** the name of the computer, the free and the total space in GB, whether files can still be uploaded, and whether space is being cleared. Everything else stands on the page.
- **At most three notices for one shortage:** when it begins, when the disk is full, when it is over. At the stage in between only the cleaning becomes more frequent.
- **Full a second time** is told again only after one whole day with enough room for uploads.
- **Connection lost, session quiet, message without an answer, promise past its time:** each opens its own conversation; the one about a message opens that message.
- **On the page of a computer** the first row says how much is free. Without a reading it says “no reading”, never zero, and a failed read never empties the page.
- **Limit:** a notice about a late promise that Telegram had taken before the update, but that was not yet marked as sent, may have its repeats refused, because the text has changed. After five tries it can be marked as undelivered although it arrived once.
- **Limit:** the general topic of a group has no address of its own, so a notice about it goes out without a link.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named five points. All are answered here.

- **A warning without a path.** The change gives a path to notices that had none. Where no address exists, because the dashboard has no public address or the group topic has none, the notice still names the computer or stands in its conversation. Holding it back would be worse.
- **Three notices for one shortage.** One shortage could fill a conversation with the same text. Three are enough: it begins, the disk is full, it is over. A disk that fills quickly is not hidden: the notice that it is full is never delayed, also not by an earlier one that is still waiting to be sent.
- **A whole day before “full” is told again.** The day is the rule of the shortage itself: ups and downs within a day belong to one shortage. The page of the computer shows the state at every moment, and a refused upload says so itself.
- **Undelivered after five tries.** Right, and named openly as a limit. It can touch only a late promise that was on its way while the update was installed. How often the sending is repeated is not changed here.
- **Who may see it.** The page and its reading belong to the access of the owner, as today. Team members reach the agent through conversations. A link opens nothing for a person who may not open it already.

### Framework generality

A session that is quiet or has lost its connection may run any framework. The notice speaks of its conversation only.

## Member: The page of a computer shows what uses its space

- **Harm:** the notice about a full disk is short now, so the page it opens has to say what fills the disk. Before this change that stood only in a reading for the agent, and a person had to ask for it.
- **Smallest change:** the storage row of the page opens. The figures come from the reading that is there already. One number more is passed on inside the measuring, so that a folder that could not be measured to its end keeps its last known size.
- **Left out on purpose:** no new measurement, no new route, and no button to clear something. What is cleared, and when, stays as it is.

### Summary of the change

machines.js turns the storage row into one that opens and builds its bars and notes when it is opened. When the whole disk is measured without the folders of the agent, DiskSteward passes the last known size of these folders on through pruneRunner to diskStewardMain, so an unfinished measuring does not lose it.

### Decision-point inventory

Which five folders stand there, and whether a figure is complete.

### 1. Over-block

A folder with an unusual name appears under a general word. That hides a name now and then, but never an amount.

### 2. Under-block

Names of ordinary folders in the home of a computer are shown. The page and its reading belong to the access of the owner, who can read the same names there today.

### 3. Level-of-abstraction fit

Simplest sound route: the server measures already, so only the page was missing. The one number that got lost is repaired where the measuring starts.

### Framework generality

No framework difference. The page reads the disk of a computer, whichever program answers in its conversations.

### 4. Signal and authority

It gives no new authority. The page only shows, and nothing is deleted by it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands on S2314, whose storage row it opens, and changes no other row. The times of the measurements stay as they are.

### 6. External surfaces

The storage row on the page of a computer in the dashboard.

### 6b. Operator-surface quality

The row “Storage” on the page of a computer opens on a tap. It shows up to five bars with what uses the most space, when it was measured, what could not be measured, and what was cleared last. Nothing is decided there. Agent proposes, operator approves: this change asks for no approval and touches none.

### 6c. Delight the user

A person who hears that a disk is getting full sees at one look which folder is the big one.

1. Clear visual hierarchy: closed, it is one line; open, the bars lead and the longest stands first.
2. One obvious next action: none is needed. The page answers a question.
3. Calm spacing and type: the notes between the bars look like the notes elsewhere on the page.
4. No internal ids or raw formatting: folders and agents have names, never a path, and the amounts are in GB.
5. On a phone the bars fill the column, and long notes wrap.

The pictures show invented computers and folders.

The page of a computer. Phone

- Before: upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/before-390.png

![Before: The page of a computer. Phone](shots/a-computer-shows-what-uses-its-space/before-390.png)

- After: upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/after-390.png

![After: The page of a computer. Phone](shots/a-computer-shows-what-uses-its-space/after-390.png)

The page of a computer. Computer

- Before: upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/before-1280.png

![Before: The page of a computer. Computer](shots/a-computer-shows-what-uses-its-space/before-1280.png)

- After: upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/after-1280.png

![After: The page of a computer. Computer](shots/a-computer-shows-what-uses-its-space/after-1280.png)

### 7. Multi-machine posture

The page shows the computer that was tapped. Its figures come from that computer through the existing route. One that did not answer has no reading.

### 8. Rollback cost

Reverting the commit brings the plain row back. The readings stay as they are.

### Conclusion

Whoever asks what fills a disk finds the answer one tap away, with its gaps named. To be looked at after the installation: on a computer that is low on space, the page names its largest folders, and their amounts agree with the reading.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored. The list goes when the page of the computer is closed.

### Evidence pointers

tests/unit/console-machines.test.ts, tests/unit/diskSteward.test.ts. To be looked at after the installation: on a computer that is low on space, the page names its largest folders, and their amounts agree with the reading.

### Seen before

- **Up to five bars:** agents and folders, the largest first, each with its amount in GB.
- **When it was measured** stands above the bars. What takes the space is measured only while a disk is low, so the figures can be some days old.
- **Not measured to the end:** such a folder is named with “at least” and its amount. It is never shown as zero.
- **Not opened:** personal folders, apps and the system are not looked into. Their space is one sum in one line.
- **Cleared:** how much, when and what kind. A preview says that nothing was cleared.
- **No path** is shown. Hidden folders stand together in one bar, and an unusual name becomes a general word.
- **Limit:** a computer that never ran low has no reading of what takes its space, and the page says so.
- **Limit:** files that several folders share count in each of them, and the page says that.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named four points. One is repaired in the text, three are answered here.

- **Names of folders.** Right, the text was too vague. The page and its reading belong to the access of the owner, who can read the same names there today. Team members reach the agent through conversations. No path is shown, and an unusual name becomes a general word.
- **Five bars.** Five fit on a phone without scrolling far, and the question is what fills the disk. The whole list stays in the reading, and the agent answers from it when somebody asks.
- **No ladder.** The row shows figures that are measured and served already. It decides nothing, sends nothing and has no switch, so there is nothing to try in a smaller form first. It is on with the installation.
- **A look at a real reading.** The figures were compared with a real reading by the session that measures the disk, before the code was passed. The look at the installed page is entered as an owed look with its owner.

### Second-pass review

**Reviewer:** Claude Builder Four, not the author

**Verdict:** CODE PASS on 29 December 2026, read on 29dd0f0abae4ccab1cedddd2ccd1d7f64d9ea93a with one line, which bb3d669600279d217c84231c763e80471d435656 carries, and again on b3e8d8b192eb224c5d0d1449f9604454f69c75ac and 996e328aa9144c20e67c96a6b5448116808f9351, and carried over to 2d34edae8ef0857a2a47b89a6b639a9eb48f59ff. The sealed head d4f48ff9960ac0ae00d6e1c5e408f0475dc896f6 holds exactly the same own lines on the sealed change below it, compared by program.

1. The figures and the names were read by the session that measures the disk. Its first answer was “not yet”: an agent was missing because its measuring had not come to its end. Now such a folder stands there with “at least” and its amount.
2. The words “larger than shown” no longer stand beside a folder whose own reading was complete.
3. The last two heads change nothing of this change. Only the head it stands on was repaired.
4. This is a reading of the code. The test runs are listed apart.
5. The pictures have a reviewer of their own: Claude Builder Four, who did not write the change. All four were **opened by the reviewer** on 29 December 2026. Before, the row Storage was one line; now it opens and shows when it was measured, up to five bars from the largest down, what was not fully measured or not opened, and what was cleared last. At 390 and at 1280 pixels no text is cut off or covered. All names and figures in them are invented. The pictures do not show the closed row.
- Before: upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/before-390.png
- After: upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/after-390.png
- Before: upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/before-1280.png
- After: upgrades/side-effects/shots/a-computer-shows-what-uses-its-space/after-1280.png

The change was laid on the new head of the change below it. The reader compared every own line: none differs.

Tier 1. Runtime file: dashboard/console/machines.js, src/monitoring/DiskSteward.ts, src/monitoring/diskSteward/pruneRunner.ts, src/monitoring/diskStewardMain.ts. Test file: tests/unit/console-machines.test.ts, tests/unit/diskSteward.test.ts.

- **Harm removed.** The notice about a full disk is short now, so the page it opens has to say what fills the disk. Before this change that stood only in a reading for the agent, and a person had to ask for it.
- **Smallest change.** The storage row of the page opens. The figures come from the reading that is there already. One number more is passed on inside the measuring, so that a folder that could not be measured to its end keeps its last known size.
- **Left out on purpose.** No new measurement, no new route, and no button to clear something. What is cleared, and when, stays as it is.
- **Over-block and under-block.** Over-block and under-block: what the page shows and what it leaves out.
- **Failure.** If a figure is missing or makes no sense, the page says that there is no reading, and the rest of the page stands.
- **Does the server wait?** Nobody waits. The figures come with the reading the page makes anyway, and the list is built when the row is opened.
- **Layer and authority.** It gives no new authority. The page only shows, and nothing is deleted by it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page shows the computer that was tapped. Its figures come from that computer through the existing route. One that did not answer has no reading.
- **External surfaces.** The storage row on the page of a computer in the dashboard.
- **Rollback.** Reverting the commit brings the plain row back. The readings stay as they are.
- LIVE: on with the installation

### Seen before

- **Up to five bars:** agents and folders, the largest first, each with its amount in GB.
- **When it was measured** stands above the bars. What takes the space is measured only while a disk is low, so the figures can be some days old.
- **Not measured to the end:** such a folder is named with “at least” and its amount. It is never shown as zero.
- **Not opened:** personal folders, apps and the system are not looked into. Their space is one sum in one line.
- **Cleared:** how much, when and what kind. A preview says that nothing was cleared.
- **No path** is shown. Hidden folders stand together in one bar, and an unusual name becomes a general word.
- **Limit:** a computer that never ran low has no reading of what takes its space, and the page says so.
- **Limit:** files that several folders share count in each of them, and the page says that.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named four points. One is repaired in the text, three are answered here.

- **Names of folders.** Right, the text was too vague. The page and its reading belong to the access of the owner, who can read the same names there today. Team members reach the agent through conversations. No path is shown, and an unusual name becomes a general word.
- **Five bars.** Five fit on a phone without scrolling far, and the question is what fills the disk. The whole list stays in the reading, and the agent answers from it when somebody asks.
- **No ladder.** The row shows figures that are measured and served already. It decides nothing, sends nothing and has no switch, so there is nothing to try in a smaller form first. It is on with the installation.
- **A look at a real reading.** The figures were compared with a real reading by the session that measures the disk, before the code was passed. The look at the installed page is entered as an owed look with its owner.

### Framework generality

No framework difference. The page reads the disk of a computer, whichever program answers in its conversations.
