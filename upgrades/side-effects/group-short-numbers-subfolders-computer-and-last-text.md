# Side-Effects Review — Group: short message numbers, a small folder, a named computer, and a record of a run’s last text

**Version / slug:** `group-short-numbers-subfolders-computer-and-last-text`

**Change class:** correction — corrects: observed: from 24 to 27 December 2026 sessions went through the whole folder of messages between agents at least 118 times to find one message, and on 27 December 2026 from 18:44:29 to 18:49:29 the server stood still for 136 of 300 seconds while that folder was busy, which the server itself listed every 15 seconds; on 28 December 2026 the page Notifications said that some machines did not answer and gave neither their name nor a way to them; in the 30 days before 28 December 2026 one autonomous run ended at its time limit without its last text in the conversation, and no record could say why — surface: the address that gives out one message between agents, the folder with all messages between agents, the warnings on the page Notifications, the address of the page Machines, and the stop hook of the autonomous skill with its log file

1. **Harm, one per member:** (1) Agents name a message by the first eight characters of its number, and the server knew only the full number. So sessions listed the whole folder of messages at least 118 times in four days, which helped to slow the server down. (2) The server went through the whole folder of messages between agents four times a minute. That folder only grows, and the work grew with it. (3) When a computer did not answer, the page Notifications said only that some machines did not answer. The reader had to find the page Machines and guess which computer was meant. (4) When an autonomous run ends, it sends one last text into the conversation. The script that sends it says whether the text arrived, but the hook threw that answer away. One run ended without its text, and nobody could find out why.
2. **Smallest change:** (1) The existing address for one message also takes the first eight or more characters and looks them up in the list of the newest messages. One line at the end of a message names the address. LIVE: on with the installation. (2) The server remembers which messages are not finished and lists the folder once an hour. A message that was read and then left alone for two days moves into a subfolder, at most 300 in a pass. LIVE: on with the installation. (3) Under the warning stands one link for each computer that did not answer. It opens that computer on the page Machines, once. When none of them is on the list, the link leads to the page alone. LIVE: on with the installation. (4) The hook reads the answer of the script and writes one line into a log on the machine of the run, never the text itself. LIVE: on with the installation.
3. **Left out:** (1) A search in older messages by a short number, and a search by words. (2) Deleting old messages: nothing is deleted. Also a move of all old messages in one go. (3) The words of the warning, the list of notices, the choices what is pushed, and everything that can be done on a computer stay as they are. (4) The texts at the end of a run, and how often each is sent. Nobody is told about a refused text, and nothing is sent again.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A message between agents can be read by the first eight characters of its number | group-short-numbers-subfolders-computer-and-last-text.md | upgrades/side-effects/short-numbers-subfolders-computer-and-last-text.eli16.md |
| Old read messages between agents move into subfolders, and the server no longer lists them all the time | group-short-numbers-subfolders-computer-and-last-text.md | upgrades/side-effects/short-numbers-subfolders-computer-and-last-text.eli16.md |
| The warning that a computer did not answer has a link to that computer | group-short-numbers-subfolders-computer-and-last-text.md | upgrades/side-effects/short-numbers-subfolders-computer-and-last-text.eli16.md |
| If the last text of an autonomous run ever goes missing, your agent can now say why | group-short-numbers-subfolders-computer-and-last-text.md | upgrades/side-effects/short-numbers-subfolders-computer-and-last-text.eli16.md |

The second member stands on the first, and they change one file one after the other; the third and the fourth share no file. The joined run tests all together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one finds a message by the first characters of its number, one keeps the folder of messages small, one leads from a warning to the computer it means, and one writes down whether the last text of a run arrived, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the short number a revert does. For the subfolders a revert and the move back do. For the link a revert does. For the last text of a run a revert does.

## Side-effects questions

1. **Over-block:** Eight characters that fit two messages are refused with both numbers. A message that was read stays in the big folder for two days. A computer that did not answer but is missing on the list is not named. None for the last text of a run; nothing is refused.
2. **Under-block:** A message that has left the list of the newest messages is not found by a short number; the answer says that it cannot tell. A folder with very many unfinished messages is still read in every pass. A file that another program puts there by hand is noticed within an hour, before within 15 seconds. None known for the link; it only leads to a page that the reader can already open. A refused last text is written down, but nobody is told about it.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The address asks for the same sign-in and gives out nothing that the full number would not give. No permission is touched; an approval given by a message is still found after the move, with the same checks. The link opens a description; whoever wants to do something there needs the same proof as before. The line decides nothing, and no end of a run is held. See docs/signal-vs-authority.md.
5. **Interactions:** The second member stands on the first; the short number gives the full one, and the message is then found in either place. The line with the full number stays as other parts read it; the new line comes after it. A message lies whole in exactly one place; whoever looks reads the first place and then the subfolder. A program of its own that reads this folder must do the same. The links to a stopped repair and to a lost permission use the same address and behave as before. The end of a run waits no longer than before, since the script was already waited for.
6. **External surfaces:** The text of a message between agents has one more line at its end; The folder of messages on the disk gets subfolders; no address changes; The page Notifications of the dashboard, and the page Machines when it is opened through such a link; One log file on the machine of the run.
7. **Multi-machine posture:** Each machine looks in its own list, as before. Every machine keeps and moves its own messages. The page names only computers that the server lists for this reader; nothing is sent to the computer that did not answer. The line stands on the machine of the run.
8. **Rollback cost:** revert the commit, or one member's files. A short number is refused again. Nothing is stored. Moved files stay in their subfolders, where the older program does not look: after a revert every file of a two-character subfolder goes back into the folder above it, under the same name. The links go, the warning stays. The lines stop. The file that is there can stay or be deleted.

## Framework generality

The server answers the same way whatever engine asks. The store belongs to the server and is the same for every engine. A page of the dashboard, the same for every engine. The stop hook is the one of the autonomous skill, and it writes the line whatever the text says.

## Self-action

unbounded-self-action: no timer or job is added; the pass that runs today moves read messages that are older than two days into subfolders, at most 300 in a pass.

## Tests

- The short number, on 28 December 2026: exactly the five planned cases fail without the change, and all pass with it.
- The subfolders, on 28 December 2026: seven of the eight new cases fail without the change; the eighth guards that a move never replaces a file. All pass with it.
- The link, on 28 December 2026: exactly the six planned cases fail without the change, and all pass with it.
- The last text of a run, on 28 December 2026: exactly the ten planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

No screen changes. No screen changes. Under the warning stands one new link for each computer that did not answer. No screen changes.

## 6c. Delight the user

The agent stays as quick after a year of messages as on the first day, and a warning is one tap away from the computer it means.

The pictures come from a real browser with invented content.

The warning on the page Notifications. Phone:

- Before: upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-1-warning-390.png
- After: upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-1-warning-390.png

The warning on the page Notifications. Computer:

- Before: upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-1-warning-1280.png
- After: upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-1-warning-1280.png

The page Machines as the link opens it. Phone:

- Before: upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-2-computer-390.png
- After: upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-2-computer-390.png

The page Machines as the link opens it. Computer:

- Before: upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-2-computer-1280.png
- After: upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-2-computer-1280.png

The warning when the list of computers cannot be read. Phone:

- Before: upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-3-no-list-390.png
- After: upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-3-no-list-390.png

The warning when the list of computers cannot be read. Computer:

- Before: upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-3-no-list-1280.png
- After: upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-3-no-list-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer: the pass over the messages that runs today lists the folder once an hour instead of every 15 seconds, and moves old read messages. A short number is looked up once for each question. At most 300 read messages move in a pass; a refused move is counted in one line of the log and tried again after the next listing, within an hour. A link opens its computer once. One line for each last text; nothing is sent again.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The server knew only the full number, while agents write the first eight characters. The work of a pass grew with every message ever written. A warning named no computer and led nowhere. The hook threw away the answer of the script that sends the last text.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the short number; one run for the subfolders; one run for the link; one run for the last text of a run), every run completed; every point is answered in the member's record: One completed run for the short number on 27 December 2026, all points answered in the record of the change, One completed run for the subfolders on 27 December 2026, seven notes, all answered in the record of the change, One completed run for the link on 28 December 2026, three points, one corrected in the change and all answered in its record, One completed run for the last text of a run on 28 December 2026, four points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-1-warning-390.png, upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-1-warning-390.png, upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-1-warning-1280.png, upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-1-warning-1280.png, upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-2-computer-390.png, upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-2-computer-390.png, upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-2-computer-1280.png, upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-2-computer-1280.png, upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-3-no-list-390.png, upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-3-no-list-390.png, upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-3-no-list-1280.png, upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-3-no-list-1280.png. The link stands directly under the warning and names the computer; the computer opens as a sheet; without a list the link reads See machines.

## Member: A message between agents can be read by the first eight characters of its number

### Three questions

1. **Harm removed, and how often:** nobody has to list the whole folder of messages any more to find one by its short number. Agents name a message by the first eight characters of its number, and the server knew only the full number. From 24 to 27 December 2026 sessions therefore went through the folder at least 118 times. Such listings, together with others, made it so slow on 27 December that the server stood still for 136 of 300 seconds.
2. **Smallest change:** the existing address for one message also takes the first eight or more characters. It looks them up in the list of the newest messages, which the server keeps anyway. One line at the end of every message names the address.
3. **Left out on purpose:** a search in older messages by a short number: the list does not hold them, and the answer says so. Also a search by words.

### What is known and what is inferred

- Known: the list holds the newest messages only. For an older one the answer is that the server cannot tell, never that the message does not exist.
- Known: a number that is not made of the letters a to f, digits and dashes is found by its full form only, as before.
- Known: the list can hold one message that begins so while an older one, no longer in the list, begins the same. The answer therefore always carries the full number. In a trial with a large list no two numbers began with the same eight characters.
- Known: eight is what the messages themselves write. A shorter piece fits several messages more often.
- Known: a copy of the list was tried with 60 short numbers: 60 right, none wrong, about 13 thousandths of a second each.
- Known: other listings of the folder, by time or by words, are not ended by this change.
- Not measured: how many listings of the folder remain. They are counted two days after the installation.

### What changes

- `src/server/routes.ts`: `GET /messages/:id` takes 8 to 35 characters of a number. One match gives the message as before; several give all their numbers and no message; none gives a plain answer that it cannot tell, and whether the list is missing.
- `src/messaging/MessageStore.ts`: `findIdsByStart` reads the list without blocking the server and without listing a folder.
- `src/messaging/MessageRouter.ts` and `types.ts` pass it on.
- `src/messaging/MessageFormatter.ts`: one more line at the end of a message names the address.

### 1. Over-block

Eight characters that fit two messages are refused with both numbers, although the reader may have meant the newer one.

### 2. Under-block

A message that has left the list is not found by a short number.

### 3. Level-of-abstraction fit

At the address that already gives out one message.

### 4. Signal vs authority compliance

The address asks for the same sign-in as before, and gives out nothing that the full number would not give: whoever may ask here may read every message of this server already, by its number or in the inbox. The several numbers of one answer are all named, none is left out.

### 4b. Judgment-point check

None.

### 5. Interactions

The line with the full number stays the way other parts read it: it still ends with the number. The new line comes after it.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

An agent finds the message another one speaks of at once, without a search.

### Self-action
none new.

### Simplest robust route
simplestRobustRoute: Required outcome: a message can be found by what agents really write. A search through the folder is out: it is the very cost this change removes. Failure prevented: a listing of all messages for one of them. Guard: tests ask with one match, with several, with none, without a list, and with characters that are not allowed.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine answers from its own messages, for the short number as for the full one today. Reason: machine-local by nature, since a message is kept where it was sent or received, and an agent asks for one that reached its own machine.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every address and function that gives out one message, and the list of the newest messages
- **Found:** the address for a full number and the list were both there
- **Differs:** only the step from the short number to the full one was missing.

### Constitution check

One run on 27 December 2026 checked an earlier version of this text against every rule, with five notes. Two led to repairs: a missing list is now named as missing, and several matches are all named, not only the first ten. The other three: eight characters is what the messages write; the numbers in an answer go only to those who may read every message here already; a message is looked up on the machine that keeps it, as with the full number.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code read before the seal: PASS on 27 December 2026 on the change laid on its predecessors. A request with several matches answers 409 with the full numbers: confirmed as right. A wish to put the new words into the line with the number was not followed: another part of the program knows a message by that line only when nothing follows the number.

## Member: Old read messages between agents move into subfolders

### Three questions

1. **Harm removed, and how often:** the server does not go through the whole folder of messages between agents four times a minute any more. That folder only grows, and the work grew with it. On 27 December 2026, from 18:44:29 to 18:49:29, the folder was busy and the server stood still for 136 of 300 seconds. In a trial with 250,000 invented messages each listing kept the server busy for about 310 thousandths of a second, every 15 seconds.
2. **Smallest change:** two steps in the one file that keeps the messages. The server remembers which messages are not finished and lists the folder once an hour instead of every 15 seconds. A message that was read and then left alone for two days moves into a subfolder named by its first two characters, at most 300 in a pass.
3. **Left out on purpose:** deleting old messages: nothing is deleted. Also a move of all old messages in one go, and a new kind of store.

### What is known and what is inferred

- Known: a message that another program puts into the folder by hand is noticed after at most an hour, before after 15 seconds. The source has no such program.
- Known from a trial with 250,000 invented messages: a repeated pass took about 310 thousandths of a second of blocking work before and about 1 after. The first pass after a start reads every message once, as before, about 26 seconds, without blocking.
- Known: a pass that moves 300 messages costs about 90 thousandths of a second of work and does not block. About 72,000 messages move in an hour.
- Known: an older version of the program does not find a message that has moved. Only messages that were read and are older than two days are concerned. The way back is to move the files up again: every file of a two-character subfolder goes back into the folder above it, under the same name.
- Known: a program that reads this folder on its own must look in the subfolder too. The two places in the program that do so are part of this change.
- Known: the two days are counted from the last change that the server saw. A read message that was changed after that can move a little early; it is found and changed at its new place as well.
- Known: a damaged file is read again in every pass, as before, one small read each. A refused move is tried again once an hour at most.
- Known: a file that another program puts into the folder by hand is noticed at the next listing, within an hour. The server's own messages are known at once.
- Not measured: the effect on the running server. It is counted two days after the installation.

### What changes

- `src/messaging/MessageStore.ts`: every message saved is noted as unfinished until it was read; the retry pass reads only these. Once an hour the folder is listed, and read messages older than two days are put on a list to move. `shelveLetter` moves one with a single rename, under the same order that protects changes. Reading, changing, listing and ending a message look at the first place and then in the subfolder.
- `src/server/purposeReviewServiceRuntime.ts` and `src/localVerify/PlannedGapStore.ts` read this folder on their own and now look in both places.

### 1. Over-block

A message that was read stays in the big folder for two days, although nobody may need it.

### 2. Under-block

A folder with very many unfinished messages is still read in every pass; that number does not grow with time.

### 3. Level-of-abstraction fit

In the store itself, the one place that writes into this folder.

### 4. Signal vs authority compliance

No permission is touched. An approval that is given by a message is still found after the move, with the same checks of sender and content; a message that approves nothing still approves nothing.

### 4b. Judgment-point check

The two days, the 300 in a pass and the one hour are fixed numbers that decide only when a file moves, never whether a message is delivered or found. A wrong value costs a little time or a fuller folder, so nobody has to weigh them.

### 5. Interactions

A message moves only one way and by one step on the disk, so it is always whole in exactly one place. Whoever looks reads the first place first and then the subfolder; as the move goes only from the first to the second, one of the two looks finds it. A change that arrives during a move waits and is written at the new place. A stop in the middle leaves the message at the old or at the new place. The backup of the program does not take this folder, neither before nor after; a copy made by other means must include the subfolders.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

The agent stays as quick after a year of messages as on the first day.

### Self-action
the server moves read messages that are older than two days into subfolders, at most 300 in a pass. A refused move is counted in one line of the log and tried again after the next listing.

### Simplest robust route
simplestRobustRoute: Required outcome: the work of a pass depends on the unfinished messages and not on all that were ever written. Deleting old messages is out: they are the record of what was agreed. Failure prevented: a server that is slower every week. Guard: tests move, read, change, list and end a message, also in the middle of a move, and count how often the folder is listed.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine keeps and orders its own folder of messages. Reason: machine-local by nature, since it is the record of what this machine sent and received.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Files that have moved stay in their subfolders, and the older program does not look there. So after the revert every file of a two-character subfolder goes back into the folder above it, under the same name. No file is changed in its content by the move.

### Seen before

- **Searched:** every place in the program that names the folder of messages
- **Found:** the store and two readers beside it; ended messages already have their own folder, which is emptied after 30 days
- **Differs:** read messages stayed in the big folder for ever, and the retry pass listed them all.

### Constitution check

One run on 27 December 2026 checked an earlier version of this text against every rule, with seven notes. One led to a repair of this text: after a revert the moved files have to go back up, and that is now written under Rollback. Three ask for limits that follow the load instead of the two days, the 300 in a pass and the one hour: these decide only when a file moves, never whether a message is delivered or found. The other three: a refused move is tried again once an hour at most and a damaged file costs one small read in a pass, as before; a message that was changed late can move a little early and is found all the same; every machine keeps its own messages, as before.

### Second-pass review

**Reviewer:** No Security Stalls (non-author), code read before the seal: PASS on 27 December 2026 on the change laid on its predecessors. Its one point is in: when a move is refused, a change that waits for the same message is written at the first place. Added afterwards: a move never replaces a file that is there already. Both additions read on 28 December 2026: PASS.

## Member: The warning that a computer did not answer leads to that computer

- **Harm:** The page Notifications gathers the notices of all computers of an agent. When a computer does not answer, the page says that some machines did not answer. It did not say which, and it offered no way on. The reader had to leave the page, find the page Machines and guess which computer was meant.
- **Smallest change:** Under the warning stands one link for each computer that did not answer. It opens that computer on the page Machines, once. When none of them is on the list of this reader, the link leads to the page Machines alone.
- **Left out on purpose:** The words of the warning, the list of notices, the choices what is pushed, and everything that can be done on a computer stay as they are.

### Summary of the change

computerLinks in notifications.js makes one link for each computer that did not answer and that stands on the list of this reader, or one link to the page when none does. renderMachines in machines.js reads the computer from the address, opens its sheet once and takes it out of the address.

### Decision-point inventory

Which computers get a link? Those that did not answer and that this reader's own list holds. What is written on it? The name, or that it is unnamed. When does the computer open? Once, when the page is opened through the link.

### 1. Over-block

A computer that did not answer but is missing on the list is not named, although it may exist. The warning still says that some did not answer.

### 2. Under-block

None known. The link is only a way to a page that the reader can already open.

### 3. Level-of-abstraction fit

Simplest sound route: The page, which already holds both answers. The server still decides which computers a reader sees.

### Framework generality

The same for every framework: this is a page of the dashboard and does not touch a session.

### 4. Signal and authority

No decision is new. The link opens a description; whoever wants to do something there needs the same proof as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The links to a stopped repair and to a lost permission use the same address with one more word; they are told apart by it and behave as before. A refresh of the page Machines does not open the sheet again, because the address no longer names the computer.

### 6. External surfaces

The page Notifications of the dashboard, and the page Machines when it is opened through such a link.

### 6b. Operator-surface quality

Under the warning stands one link for each computer that did not answer, with the name of that computer. Nothing else on the page is new. The link only opens the place where the computer is described; it presses nothing there. Agent proposes, operator approves: every decision about a computer stays where it was, behind its own proof.

### 6c. Delight the user

A person who reads that a computer did not answer is one tap away from what is known about it.

1. Clear visual hierarchy: the warning first, its link directly under it, then the notices.
2. One obvious next action: Open, followed by the name of the computer.
3. Calm spacing and type: the link is one plain line without a box of its own.
4. No internal ids or raw formatting: a computer without a name is called unnamed, never by its id.
5. On a phone the link is 44 pixels high, and the computer opens as a sheet that closes with one tap.

The pictures show invented computers and an invented notice.

The warning on the page Notifications. Phone

- Before: upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-1-warning-390.png

![Before: The warning on the page Notifications. Phone](shots/a-warning-leads-to-its-computer/before-1-warning-390.png)

- After: upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-1-warning-390.png

![After: The warning on the page Notifications. Phone](shots/a-warning-leads-to-its-computer/after-1-warning-390.png)

The warning on the page Notifications. Computer

- Before: upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-1-warning-1280.png

![Before: The warning on the page Notifications. Computer](shots/a-warning-leads-to-its-computer/before-1-warning-1280.png)

- After: upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-1-warning-1280.png

![After: The warning on the page Notifications. Computer](shots/a-warning-leads-to-its-computer/after-1-warning-1280.png)

The page Machines, before without a way to it, after as the link opens it. Phone

- Before: upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-2-computer-390.png

![Before: The page Machines, before without a way to it, after as the link opens it. Phone](shots/a-warning-leads-to-its-computer/before-2-computer-390.png)

- After: upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-2-computer-390.png

![After: The page Machines, before without a way to it, after as the link opens it. Phone](shots/a-warning-leads-to-its-computer/after-2-computer-390.png)

The page Machines, before without a way to it, after as the link opens it. Computer

- Before: upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-2-computer-1280.png

![Before: The page Machines, before without a way to it, after as the link opens it. Computer](shots/a-warning-leads-to-its-computer/before-2-computer-1280.png)

- After: upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-2-computer-1280.png

![After: The page Machines, before without a way to it, after as the link opens it. Computer](shots/a-warning-leads-to-its-computer/after-2-computer-1280.png)

The warning when the list of computers cannot be read. Phone

- Before: upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-3-no-list-390.png

![Before: The warning when the list of computers cannot be read. Phone](shots/a-warning-leads-to-its-computer/before-3-no-list-390.png)

- After: upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-3-no-list-390.png

![After: The warning when the list of computers cannot be read. Phone](shots/a-warning-leads-to-its-computer/after-3-no-list-390.png)

The warning when the list of computers cannot be read. Computer

- Before: upgrades/side-effects/shots/a-warning-leads-to-its-computer/before-3-no-list-1280.png

![Before: The warning when the list of computers cannot be read. Computer](shots/a-warning-leads-to-its-computer/before-3-no-list-1280.png)

- After: upgrades/side-effects/shots/a-warning-leads-to-its-computer/after-3-no-list-1280.png

![After: The warning when the list of computers cannot be read. Computer](shots/a-warning-leads-to-its-computer/after-3-no-list-1280.png)

### 7. Multi-machine posture

The page works with the list of computers that the server gives this reader. A computer that is not on that list is not named and gets no link of its own. If the list cannot be read, or holds none of them, the link See machines leads to the page alone. Nothing is sent to the computer that did not answer.

### 8. Rollback cost

Reverting removes the links; the warning stays. A saved link then opens the page Machines without a sheet.

### Conclusion

Whoever reads that a computer did not answer gets to it with one tap. To be looked at after the installation: the next time a computer does not answer, the page Notifications names it and one tap opens it; reading only, no computer is stopped for it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored.

### Evidence pointers

tests/unit/console-notifications-partial.test.ts, tests/unit/console-notifications-tiles.test.ts, tests/unit/console-machine-parts.test.ts. To be looked at after the installation: the next time a computer does not answer, the page Notifications names it and one tap opens it; reading only, no computer is stopped for it.

### Seen before

- **Searched:** every place on the page that says a machine did not answer. There are four: the notices and the choices, each on the page and in its opened tile. All four get the link.
- **Reused:** the page Machines, its sheet for one computer, the list of computers that the page Notifications already reads, and the shared rule for what counts as a name.
- **Other links with a computer in the address:** the ones to a stopped repair and to a lost permission keep their own way and open no sheet.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named three points; all are answered here.

- **Every warning has a path.** Right, and the change is corrected. When the list of computers could not be read, or held none of those that did not answer, the warning stood alone. Now it carries the link See machines, which leads to the page and names nobody. A new case holds it.
- **Live proof.** The shipped pages were opened in a real browser at phone and computer width, the link was tapped with a real click and the computer opened. The answers were invented, because no computer is stopped for a trial. The look on a running installation follows the first time a computer does not answer.
- **No deferrals.** Kept. Nothing of the change is put off. The look after the installation has an owner and stands on their list outside this record.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head 84cc60d0b615f385f47599fd0a1617daed3b9f85; an earlier head was read whole, then the difference to this one.

1. A link of its own goes only to a computer on the list this reader received, and an id is never shown as text. Checked.
2. The computer opens by the same tap as its card, and its name leaves the address at once, so a refresh does not open it again. Checked.
3. The links to a stopped repair and to a lost permission win over the new one. Checked.
4. If the page Machines cannot read its list, the address keeps the computer, so a later refresh still opens it. Accepted.
5. When no computer of the warning is on the list, the link See machines names nobody and carries no id. Checked.
6. **Pictures reviewed (c3-computerlink):** before-1-warning-390.png, before-1-warning-1280.png, after-1-warning-390.png, after-1-warning-1280.png, before-2-computer-390.png, before-2-computer-1280.png, after-2-computer-390.png, after-2-computer-1280.png, before-3-no-list-390.png, before-3-no-list-1280.png, after-3-no-list-390.png, after-3-no-list-1280.png, on 28 December 2026, opened by the reviewer of the pictures, Constitutional Alignment, who wrote the first draft of the patch and approved all twelve; No Security Stalls opened three of them at phone width.

Tier 1. Runtime file: dashboard/console/notifications.js, dashboard/console/machines.js. Test file: tests/unit/console-notifications-partial.test.ts, tests/unit/console-notifications-tiles.test.ts, tests/unit/console-machine-parts.test.ts.

- **Harm removed.** The page Notifications gathers the notices of all computers of an agent. When a computer does not answer, the page says that some machines did not answer. It did not say which, and it offered no way on. The reader had to leave the page, find the page Machines and guess which computer was meant.
- **Smallest change.** Under the warning stands one link for each computer that did not answer. It opens that computer on the page Machines, once. When none of them is on the list of this reader, the link leads to the page Machines alone.
- **Left out on purpose.** The words of the warning, the list of notices, the choices what is pushed, and everything that can be done on a computer stay as they are.
- **Over-block and under-block.** Which computer gets a link.
- **Failure.** If the list of computers cannot be read, the link See machines leads to the page Machines and names nobody. If the computer is no longer on the list of the page Machines, that page says: That computer is no longer listed. If the page Machines cannot be read, it says so, as before.
- **Does the server wait?** None is added. The page uses the answers it already asks for.
- **Layer and authority.** No decision is new. The link opens a description; whoever wants to do something there needs the same proof as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page works with the list of computers that the server gives this reader. A computer that is not on that list is not named and gets no link of its own. If the list cannot be read, or holds none of them, the link See machines leads to the page alone. Nothing is sent to the computer that did not answer.
- **External surfaces.** The page Notifications of the dashboard, and the page Machines when it is opened through such a link.
- **Rollback.** Reverting removes the links; the warning stays. A saved link then opens the page Machines without a sheet.
- LIVE: on with the installation

### Seen before

- **Searched:** every place on the page that says a machine did not answer. There are four: the notices and the choices, each on the page and in its opened tile. All four get the link.
- **Reused:** the page Machines, its sheet for one computer, the list of computers that the page Notifications already reads, and the shared rule for what counts as a name.
- **Other links with a computer in the address:** the ones to a stopped repair and to a lost permission keep their own way and open no sheet.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named three points; all are answered here.

- **Every warning has a path.** Right, and the change is corrected. When the list of computers could not be read, or held none of those that did not answer, the warning stood alone. Now it carries the link See machines, which leads to the page and names nobody. A new case holds it.
- **Live proof.** The shipped pages were opened in a real browser at phone and computer width, the link was tapped with a real click and the computer opened. The answers were invented, because no computer is stopped for a trial. The look on a running installation follows the first time a computer does not answer.
- **No deferrals.** Kept. Nothing of the change is put off. The look after the installation has an owner and stands on their list outside this record.

### Framework generality

The same for every framework: this is a page of the dashboard and does not touch a session.

## Member: Whether the last text of an autonomous run arrived stands in a log

- **Harm:** When an autonomous run ends, it sends one last text into the conversation. The script that sends it says whether the text arrived, was refused or may have arrived, but the hook threw that answer away. In the 30 days before 28 December 2026 one run ended without its text, and nobody could find out why.
- **Smallest change:** The hook reads the script's answer and writes one line into a log on the machine of the run: when, which conversation, which run, arrived, not sent or uncertain, and the name of the rule or the status number. The text itself is never in it.
- **Left out on purpose:** The texts at the end of a run stay word for word, and each is sent once as before. Nobody is told about a refused text, no session is held and nothing is sent again. The end of a run waits no longer than before: the script was already waited for. The other channels stay as they are.

### Summary of the change

One line in a log says whether the last text of a run arrived, was not sent or is uncertain, and why.

### Decision-point inventory

Did the text arrive? Only the reply script's own fixed words decide it. What may still arrive counts as uncertain and is looked for first, so that it is never called refused.

### 1. Over-block

None. Nothing is held back or refused by this change.

### 2. Under-block

Nobody is told by itself about a text that was not sent; it stands in the log until somebody reads it. That is on purpose until the log has shown such a case.

### 3. Level-of-abstraction fit

Simplest sound route: The answer was lost in the hook, so it is kept in the hook. The reply script and the server know nothing of the end of a run.

### Framework generality

The stop hook is the same for Claude Code and Codex. The new lines print nothing, so the answer that Codex reads from the hook stays as it was.

### 4. Signal and authority

No right is widened. The hook writes one line into its own log folder. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Stands on the change that lets a stuck run say one thing once. An agent that has not yet got that version of the hook gets both at once.

### 6. External surfaces

No page is changed and no message is new.

### 7. Multi-machine posture

The log lies on the machine on which the run ended, beside the hook's other logs. It is not copied to other machines.

### 8. Rollback cost

Reverting the change stops the lines. The file that is there can stay or be deleted.

### Conclusion

An end without a word can be explained afterwards, and nothing else about the end of a run is different. To be looked at after the installation: the lines of the log until 30 January 2027. Right is: arrived. A text that was not sent at the end of a met goal would be the reason to tell the session.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No leftover and no later step in the code.

### Evidence pointers

tests/unit/autonomous-stop-hook-notify.test.ts. To be looked at after the installation: the lines of the log until 30 January 2027. Right is: arrived. A text that was not sent at the end of a met goal would be the reason to tell the session.

### Seen before

- **Searched:** every place that ends a run and every outcome the reply script can print.
- **Who calls it:** the nine places in the stop hook that say the last text of a run.
- **Reused:** the reply script's own words for its outcomes, and the way the hook already writes its other logs. No route, no store, no timer and no command is new.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named four points; all are answered here.

- **A refusal stays a refusal.** Kept for the record, and said openly for the rest. Until now the answer to the last text of a run was thrown away. This change writes it down with its reason and never turns a refusal or an uncertain answer into "arrived". It tells nobody. In a count over 30 days all counted runs had ended at their time limit, where the run may not go on to say it differently. What the lines show decides whether telling somebody comes as a change of its own.
- **No manual work.** Kept. The line is written by itself at each end of a run. The one look at the lines is a planned one with a day, not something a person has to remember when a text is missing.
- **No deferrals.** Kept. The look has an owner and a day, 30 January 2027, in the order of this change, and a rule for its result: one text that was not sent at the end of a met goal is enough for the second part.
- **Judgment within floors.** Kept as it is today. The hook sends the text once, as before. The reply script itself puts a text that could not be delivered into a queue for a later try. A second try from the hook could put the same text in the chat twice, because an unclear answer does not prove that nothing arrived.

### Second-pass review

**Reviewer:** Claude Builder Two, a session that did not write the change, read the whole difference and then the repair on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head 1de9eae3d54a4340752281ba18f20a239a6364f4; read on 928aad76, which holds the same lines.

1. A server error was written as not sent, although the text may still arrive. Now only an answer in the four hundreds counts as not sent; a call that is still in flight and a queue that could not be checked are uncertain. Each has a case.
2. A suppressed duplicate looked like a missing text. It has its own reason now, and a case.
3. What may still arrive is looked for first, so it is never called not sent. Read and right.
4. The updater replaces only the exact hook of the change before, by its sum. The end of a run waits no longer than before. Read and right.

Tier 1. Runtime file: .claude/skills/autonomous/hooks/autonomous-stop-hook.sh, src/core/PostUpdateMigrator.ts, src/data/awareness/autonomous-stop-text.md. Test file: tests/unit/autonomous-stop-hook-notify.test.ts.

- **Harm removed.** When an autonomous run ends, it sends one last text into the conversation. The script that sends it says whether the text arrived, was refused or may have arrived, but the hook threw that answer away. In the 30 days before 28 December 2026 one run ended without its text, and nobody could find out why.
- **Smallest change.** The hook reads the script's answer and writes one line into a log on the machine of the run: when, which conversation, which run, arrived, not sent or uncertain, and the name of the rule or the status number. The text itself is never in it.
- **Left out on purpose.** The texts at the end of a run stay word for word, and each is sent once as before. Nobody is told about a refused text, no session is held and nothing is sent again. The end of a run waits no longer than before: the script was already waited for. The other channels stay as they are.
- **Over-block and under-block.** Deleting the log loses nothing but the record; the next run starts it again.
- **Failure.** If the log cannot be written, the run ends as before and only the line is missing. If the script prints something unknown, the outcome is written as uncertain, never as arrived.
- **Does the server wait?** No. The hook already waited for the script. Reading its answer and writing one line takes a few hundredths of a second.
- **Layer and authority.** No right is widened. The hook writes one line into its own log folder. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The log lies on the machine on which the run ended, beside the hook's other logs. It is not copied to other machines.
- **External surfaces.** No page is changed and no message is new.
- **Rollback.** Reverting the change stops the lines. The file that is there can stay or be deleted.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that ends a run and every outcome the reply script can print.
- **Who calls it:** the nine places in the stop hook that say the last text of a run.
- **Reused:** the reply script's own words for its outcomes, and the way the hook already writes its other logs. No route, no store, no timer and no command is new.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named four points; all are answered here.

- **A refusal stays a refusal.** Kept for the record, and said openly for the rest. Until now the answer to the last text of a run was thrown away. This change writes it down with its reason and never turns a refusal or an uncertain answer into "arrived". It tells nobody. In a count over 30 days all counted runs had ended at their time limit, where the run may not go on to say it differently. What the lines show decides whether telling somebody comes as a change of its own.
- **No manual work.** Kept. The line is written by itself at each end of a run. The one look at the lines is a planned one with a day, not something a person has to remember when a text is missing.
- **No deferrals.** Kept. The look has an owner and a day, 30 January 2027, in the order of this change, and a rule for its result: one text that was not sent at the end of a met goal is enough for the second part.
- **Judgment within floors.** Kept as it is today. The hook sends the text once, as before. The reply script itself puts a text that could not be delivered into a queue for a later try. A second try from the hook could put the same text in the chat twice, because an unclear answer does not prove that nothing arrived.

### Framework generality

The stop hook is the same for Claude Code and Codex. The new lines print nothing, so the answer that Codex reads from the hook stays as it was.
