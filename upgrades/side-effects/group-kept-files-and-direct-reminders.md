# Side-Effects Review — Group: cleaning old logs leaves databases alone, a reminder leads to its project, and a pile that stands still says so

**Version / slug:** `group-kept-files-and-direct-reminders`

**Change class:** correction — corrects: observed: in December 2026 the cleaner of old logs changed a database file in place, and such a change breaks a database; on 26 December 2026 the check that runs before a message is sent stopped, twice, a command that only wrote a file whose text named a message route; opening a project request without a chat link went to the full list of conversations at both phone and desktop widths; a queue with open items and no completion in a full week was called holding on 26 December 2026 — surface: the cleaner of old logs of an agent and the grounding-before-messaging hook and links from project and check-in reminders on the dashboard and the Pace card under Work, the pace page of the phone app and the reading behind both

1. **Harm, one per member:** (1) The cleaner changes text inside old logs without making the file longer or shorter. In one of its folders it took every file, whatever it is. A database that lay there was changed in the middle and could no longer be read. Seen in December 2026. (2) Before an agent sends a message, a hook checks the text. It searched the whole command for the name of a message route, so it also stopped a command that only wrote a file whose text named such a route. Seen twice on 26 December 2026. (3) A project reminder and a check-in reminder on the dashboard could both open the same general list of conversations, so the person had to find the matching one alone. (4) A queue with open items and nothing done for a week was called "holding". The page showed it in the healthy colour and said that every pile was keeping up.
2. **Smallest change:** (1) One check at the place every file passes, and the same check where an unfinished write is completed after a restart: by name before a file is opened, and by content before anything in it is changed. (2) When the search finds something, the text that a command only writes into a file is taken out, and the same search runs once more on the rest. (3) The reminders use the existing chat link reader and project link builder, and a check-in without a conversation shows the existing Check in button. (4) One new verdict takes the place of holding when work was open at the start of a full week, work is open now, and nothing was completed in between.
3. **Left out:** (1) A database that was changed before is not repaired. Which folders are looked at, and what is cleaned in a text file, stay as they are. (2) The search itself, the check of the message, what a stopped message looks like, and every other hook. (3) Which requests are shown, the work board, permissions, the confirmation of a check-in and the contents of every conversation. (4) How arrivals and completions are counted, every other verdict and its order, the speeding up of the sorting rounds, and the notices. The guide text for agents still lists only the older words.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A file that is not text is skipped and counted with a reason | group-kept-files-and-direct-reminders.md | upgrades/side-effects/kept-files-and-direct-reminders.eli16.md |
| The check before a message no longer stops a command that only writes a file | group-kept-files-and-direct-reminders.md | upgrades/side-effects/kept-files-and-direct-reminders.eli16.md |
| A reminder on the dashboard opens the project, conversation or check-in it is about | group-kept-files-and-direct-reminders.md | upgrades/side-effects/kept-files-and-direct-reminders.eli16.md |
| The Pace card says when work is open and nothing got done for a week | group-kept-files-and-direct-reminders.md | upgrades/side-effects/kept-files-and-direct-reminders.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or reproduced, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; for each of them a revert does.

## Side-effects questions

1. **Over-block:** A log with a zero byte is not cleaned from the piece of about 1 MB that holds it, or not at all when it stands in the first 8 KB. A file without a log name that is written in an older text code is skipped. Each is shown with the reason. A shell script written and run in one command is still checked as a whole. The format of a conversation name is still checked; a bare name from the app can now open its chat. A pile whose work waits for a person can also read as standing still; that is true, and it is no blame.
2. **Under-block:** In a file that is not text only further back, a text piece before that place may still be cleaned. The common databases are left alone as a whole. A program that reaches the network by a way that is not on the list, written and run in one command, would not be checked. The list names the usual ways. No link skips a sign-in or a confirmation. Opening a check-in never sends it. A single completion in the week still reads as holding, even when that is very little. Up to a fifth of the hours may be unmeasured.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A skipped file keeps no mark, so the cleaner looks at it again in each pass. The check of the text of a message still gets the whole command. The owner filter still decides which reminders appear. A notice about a pile that is already open stays open, and no new notice is raised.
6. **External surfaces:** the state of the cleaner can name one more reason, "not-text", and counts the bytes of such a file as skipped; agents see fewer false stops when they write a file; nothing changes for a person; the links in "Needs you" and Conversations lead to the matching project, conversation or check-in; the Pace card, the pace line of the maturation page and the pace page of the phone app say "standing still".
7. **Multi-machine posture:** everything works on its own machine. A machine with an older version shows "can't tell yet" for a pile that stands still on another machine.
8. **Rollback cost:** revert the commit, or one member's files. No migration; the next update puts the earlier check before a message back.

## Framework generality

The check before a message is installed for claude-code and codex-cli and changes for both. The reminders, the Pace card and the cleaning of old logs are the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The cleaner of old logs: without the change exactly the twelve planned cases of 45 fail. With it, joined with the main branch of 26 December, 119 unit and 3 end-to-end cases pass, none skipped. The cleaner was not run on any machine for this change.
- The check before a message: without the change exactly the eight planned cases of 50 fail. With it, joined with the main branch of 26 December, 17,563 unit, 89 integration and 126 end-to-end cases pass, none skipped.
- The links of the reminders: without the change exactly the five planned cases of 144 fail. With it, joined with the main branch of 26 December, all 1,160 cases of the named files pass, none skipped.
- The pile that stands still: without the change exactly the five planned cases of 110 fail. With it, joined with the main branch of 26 December, 1,243 unit, 44 integration and 34 end-to-end cases pass, none skipped.

## 6b. Operator-surface quality

A reminder names its project, and its link opens that project. No raw ids are shown, and at 390 pixels nothing runs off the side. The Pace card names each pile in plain words and never prints the internal verdict.

### Agent proposes, operator approves

A link from a reminder only opens a place: it answers nothing, sends nothing and checks nobody in. The Pace card only informs.

## 6c. Delight the user

A reminder leads to the thing it is about, and a pile where nothing happens no longer looks healthy.

1. Clear visual hierarchy: an opened project shows its title, state and goal together; the first sentence of the Pace card says how many piles stand still.
2. One obvious next action: Open details at a reminder; on the Pace card the pile that needs a look carries the attention colour.
3. Calm spacing and type: the same list, project rows and card as before.
4. No internal ids or raw formatting: project names, names of piles and plain numbers.
5. Polish matched across surfaces: phone and computer show the same.

The pictures of the reminders use made-up requests in a browser that was not set up, those of the Pace card made-up piles. All were taken on 26 December 2026.

A reminder about a project, opened. Phone:

Before: upgrades/side-effects/shots/open-the-request/before-390.png
After: upgrades/side-effects/shots/open-the-request/after-390.png

A reminder about a project, opened. Computer:

Before: upgrades/side-effects/shots/open-the-request/before-1280.png
After: upgrades/side-effects/shots/open-the-request/after-1280.png

The Pace card with two piles that stand still. Phone:

Before: upgrades/side-effects/shots/a-queue-that-stands-still/before-390.png
After: upgrades/side-effects/shots/a-queue-that-stands-still/after-390.png

The Pace card with two piles that stand still. Computer:

Before: upgrades/side-effects/shots/a-queue-that-stands-still/before-1280.png
After: upgrades/side-effects/shots/a-queue-that-stands-still/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 December 2026, every run named here completed; every point is answered in the member's record: one run for the cleaner of old logs, 113 standards, four possible points, all answered in the record, one run for the check before a message, three possible points, all answered in the record, the code stays, one run for the links of the reminders, 113 standards, one point: a real request is looked at after the installation, and nothing is sent for it, one run for the pile that stands still, 113 standards, four points, all answered in the record; the installed page is read once after the installation.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the pages), each one opened:** upgrades/side-effects/shots/open-the-request/before-390.png, upgrades/side-effects/shots/open-the-request/after-390.png, upgrades/side-effects/shots/open-the-request/before-1280.png, upgrades/side-effects/shots/open-the-request/after-1280.png, upgrades/side-effects/shots/a-queue-that-stands-still/before-390.png, upgrades/side-effects/shots/a-queue-that-stands-still/after-390.png, upgrades/side-effects/shots/a-queue-that-stands-still/before-1280.png, upgrades/side-effects/shots/a-queue-that-stands-still/after-1280.png. The words are as the record says, and nothing is cut at the side.

## Member: The cleaner of old logs leaves database files alone

- **Harm:** the cleaner changes text inside old logs without making the file longer or shorter. In one of its folders it takes every file, whatever it is. A database that lies there is changed in the middle and can no longer be read. Seen in December 2026.
- **Smallest change:** one check at the place every file passes, and the same check where an unfinished write is completed after a restart. Not one check per folder.
- **Left out on purpose:** a database that was changed before is not repaired. Which folders are looked at, and what is cleaned in a text file, stay as they are.

### Summary of the change

A check by name before a file is opened and by content through the open handle: a zero byte in the first 8 KB or in the piece that would be changed, for every file, and valid UTF-8 for each piece of a file that was listed without a look at its name. It stands in sweepFile and in reapplyIntent. Tier 1.

### Decision-point inventory

One: text or not text, by six name endings, a zero byte in the first 8 KB or in the piece that would be changed, and for files without a log name by valid UTF-8 in each piece.

### 1. Over-block

A text file with a zero byte is left alone from the piece of about 1 MB that holds it, or as a whole when it stands in the first 8 KB: a log with a hole from a crash is not cleaned behind the hole. Skipped is also a file without a log name that is written in an older text code than UTF-8. Each is shown with the reason.

### 2. Under-block

Each piece of about 1 MB is judged by itself. In a file that is not text only further back, a text piece before that place may be cleaned. The common databases have a zero byte in their first 16 bytes, so they are left alone as a whole.

### 3. Level-of-abstraction fit

Simplest sound route: the two places where a file is changed. A check per folder would miss the next folder.

### Framework generality

The same for claude-code, codex-cli and gemini-cli: the check looks at the file, not at who wrote it.

### 4. Signal and authority

The change takes work away from the cleaner and gives it none. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A skipped file keeps no mark, so it is looked at again in each pass: by name without opening it, else by one read of 8 KB. The first pass counts as done although a skipped file is there.

### 6. External surfaces

GET /credential-scrub can name one more reason, "not-text", for a file that was skipped. Its bytes are counted as skipped (bytesSkipped), not as waiting and not as checked.

### 7. Multi-machine posture

Each machine cleans its own files. Nothing is sent or shared.

### 8. Rollback cost

Revert the commit. Nothing stored changes.

### Conclusion

The cleaner of old logs leaves a file alone when it has the name of a database, or a zero byte in its first 8 KB, as the common databases have. One limit stays and is named under 2: in another file that turns out not to be text only further back, a text piece before that place may be cleaned. The cases use small real files in a test folder, among them a real database. The cleaner was not run on any machine for this change. None of the logs that Ladder Operations looked at on 26 December 2026 held a zero byte.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer is added.

### Evidence pointers

tests/unit/sec164-sweeper.test.ts. The cases use small real files in a test folder, among them a real database. The cleaner was not run on any machine for this change. None of the logs that Ladder Operations looked at on 26 December 2026 held a zero byte.

### Seen before

- **Searched:** every folder the cleaner lists, every place where it writes, the step after a restart, and open changes.
- **Found:** links, files with a second name and a fixed list of files were skipped already, each with a reason. Nothing looked at whether a file is text.
- **Differs:** one more reason in the same way. No new list and no new setting.

### Constitution check

One completed run, 113 standards, four possible points, all answered here. One changed a sentence of this record, none changed the code.

- **Is a name, a zero byte or valid text a proof that a file may be changed?** No, and the record does not call it one. These are reasons to leave a file alone. Before, the cleaner had none and took every file of one folder. The limit that remains stands under 2.
- **Why these limits, and why no judgment?** The common databases have a zero byte in their first 16 bytes, so the 8 KB at the start are ample. About 1 MB is the piece the cleaner already worked in. A model would have to read private logs to give an answer that a plain look at the bytes gives. An old text code or a hole from a crash costs one uncleaned piece or file, shown with the reason.
- **May a simple check stop the cleaning?** It stops a write into a file, not a message or a decision of a person. Leaving a file as it was can be undone; a broken database cannot. What was skipped is counted and shown.
- **Is the conclusion proven?** It said more than the tests show and is corrected: it now names what is left alone and the limit that stays. The cases open a real database after the pass. The cleaner was not run on any machine for this change, and the record says so.

### Second-pass review

**Reviewer:** Identity and Security Levels, and Ladder Operations. Neither built the change; both read the code and all cases.

**Verdict:** PASS on the code from both, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. A file with a database name is not opened at all, because the check stands before every open.
2. The first version looked only for a zero byte at the start of a file. Identity pointed out that a binary file without one would still be changed. Corrected: in a file that is listed without a look at its name, each piece must be valid text before anything in it is changed.
3. The second version let a log with a zero byte further back through. Corrected: the check for a zero byte comes first and holds for every piece of every file.
4. A JSON line longer than one piece was scanned beyond the part that had been checked. Corrected: it is checked as a whole.
5. A log with one stray byte that is no valid text is still cleaned. A case that existed before asks for this, and both reviewers agree.
6. An unfinished write is completed only after the same checks on the bytes around it.
7. Accepted and named in this record: each piece of about 1 MB is judged by itself, so a text piece before a piece that is not text may be cleaned.

Tier 1. Runtime file: src/core/credentialSweeper.ts, src/core/credentialSweepRunner.ts. Test file: tests/unit/sec164-sweeper.test.ts.

- **Harm removed.** The cleaner changes text inside old logs without making the file longer or shorter. In one of its folders it takes every file, whatever it is. A database that lies there is changed in the middle and can no longer be read. Seen in December 2026.
- **Smallest change.** One check at the place every file passes, and the same check where an unfinished write is completed after a restart. Not one check per folder.
- **Left out on purpose.** A database that was changed before is not repaired. Which folders are looked at, and what is cleaned in a text file, stay as they are.
- **Over-block and under-block.** A text log with a zero byte near its start, for example after a crash, is no longer cleaned. It is shown as not measured.
- **Failure.** If the start of a file cannot be read, nothing is written to it, and it is shown as unreadable, as before.
- **Does the server wait?** Nothing waits.
- **Layer and authority.** The change takes work away from the cleaner and gives it none. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine cleans its own files. Nothing is sent or shared.
- **External surfaces.** GET /credential-scrub can name one more reason, "not-text", for a file that was skipped. Its bytes are counted as skipped (bytesSkipped), not as waiting and not as checked.
- **Rollback.** Revert the commit. Nothing stored changes.
- LIVE: on with the installation

### Seen before

- **Searched:** every folder the cleaner lists, every place where it writes, the step after a restart, and open changes.
- **Found:** links, files with a second name and a fixed list of files were skipped already, each with a reason. Nothing looked at whether a file is text.
- **Differs:** one more reason in the same way. No new list and no new setting.

### Constitution check

One completed run, 113 standards, four possible points, all answered here. One changed a sentence of this record, none changed the code.

- **Is a name, a zero byte or valid text a proof that a file may be changed?** No, and the record does not call it one. These are reasons to leave a file alone. Before, the cleaner had none and took every file of one folder. The limit that remains stands under 2.
- **Why these limits, and why no judgment?** The common databases have a zero byte in their first 16 bytes, so the 8 KB at the start are ample. About 1 MB is the piece the cleaner already worked in. A model would have to read private logs to give an answer that a plain look at the bytes gives. An old text code or a hole from a crash costs one uncleaned piece or file, shown with the reason.
- **May a simple check stop the cleaning?** It stops a write into a file, not a message or a decision of a person. Leaving a file as it was can be undone; a broken database cannot. What was skipped is counted and shown.
- **Is the conclusion proven?** It said more than the tests show and is corrected: it now names what is left alone and the limit that stays. The cases open a real database after the pass. The cleaner was not run on any machine for this change, and the record says so.

### Framework generality

The same for claude-code, codex-cli and gemini-cli: the check looks at the file, not at who wrote it.

## Member: A command that only writes a file is not taken for a message

- **Harm:** before an agent sends a message, a hook checks the text. It decided what a message is by searching the whole command for the name of a message route. So it also stopped a command that only wrote a file, when the text of the file named such a route. Seen twice on 26 December 2026.
- **Smallest change:** when the search finds something, the text that a command only writes into a file is taken out, and the same search runs once more on the rest.
- **Left out on purpose:** the search itself, the check of the message, what a stopped message looks like, and every other hook. A script that is written in one command and run in the next one is not caught, as before.

### Summary of the change

outside_written_files takes out quoted text that goes only into a file, then the old search runs again. Tier 1.

### Decision-point inventory

One: whether a text in a command is only written into a file.

### 1. Over-block

This change removes one. A shell script written and run in one command is still checked as a whole.

### 2. Under-block

A program that reaches the network by a way that is not on the list, written and run in one command, would not be checked. The list names the usual ways.

### 3. Level-of-abstraction fit

Simplest sound route: the hook that decides whether a command is a message.

### Framework generality

The same for claude-code and codex-cli: both use the installed hook. gemini-cli does not use it, before and after.

### 4. Signal and authority

The hook keeps its authority to stop a message. What counts as a message is judged in fewer cases, never in more. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The check of the text still gets the whole command.

### 6. External surfaces

None for users. Agents see fewer false stops.

### 7. Multi-machine posture

None. Each machine runs its own hook.

### 8. Rollback cost

Revert the commit. The next update puts the old hook back.

### Conclusion

Writing about a message is not sending one. Nothing was measured. The extra step runs only when the first search has found something.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None added: no timer, no loop, no stored state.

### Evidence pointers

tests/unit/grounding-hook-block-stderr.test.ts. Nothing was measured. The extra step runs only when the first search has found something.

### Seen before

- **Searched:** both copies of the hook, its tests, the check that it calls, what has landed on these files, and open changes.
- **Found:** the check it calls already treats letters between sessions apart; that comes later and does not help here.
- **Differs:** nothing prior differs.

### Constitution check

One completed run, 113 standards, three possible points, all answered here; the code stays.

- **Can a harmless command still be stopped?** Yes. A command that prints or talks about a message address without writing a file is still taken for a message, as before. This change makes such stops rarer and adds none. The order was: if the two cannot be told apart safely, the check wins.
- **Does the search prove that a command sends?** No, and it does not claim to. It decides only whether the text is checked first. What is taken out of the search is the content written into a file, and only when nothing in the same command can run that file or send it. In doubt the text stays in. The ways of sending that the search never knew are the same before and after.
- **Are other programs protected in another way?** The check is installed for Claude Code and Codex, and both get the change. Gemini CLI does not have it, before and after. Bringing it there is a change of its own and would not belong in this repair.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change, read the code and tried it with commands of its own.

**Verdict:** PASS on the code, on 26 December 2026. The proof are the runs named in this record, not this reading.

1. The first version let four kinds of sends go free. They are repaired, and each has a case.
2. Both copies of the hook hold the same function.
3. When a text cannot be told apart safely, the check runs as before.

Tier 1. Runtime file: src/templates/hooks/grounding-before-messaging.sh, src/core/PostUpdateMigrator.ts. Test file: tests/unit/grounding-hook-block-stderr.test.ts.

- **Harm removed.** Before an agent sends a message, a hook checks the text. It decided what a message is by searching the whole command for the name of a message route. So it also stopped a command that only wrote a file, when the text of the file named such a route. Seen twice on 26 December 2026.
- **Smallest change.** When the search finds something, the text that a command only writes into a file is taken out, and the same search runs once more on the rest.
- **Left out on purpose.** The search itself, the check of the message, what a stopped message looks like, and every other hook. A script that is written in one command and run in the next one is not caught, as before.
- **Over-block and under-block.** A file that is written and run in one command is still stopped when its text names a route, unless it is a program text that can neither reach the network nor start another program.
- **Failure.** If python3 is missing or the new step fails, the whole command is searched, as before.
- **Does the server wait?** No. It stops work of agents on this project.
- **Layer and authority.** The hook keeps its authority to stop a message. What counts as a message is judged in fewer cases, never in more. See docs/signal-vs-authority.md.
- **Multi-machine posture.** None. Each machine runs its own hook.
- **External surfaces.** None for users. Agents see fewer false stops.
- **Rollback.** Revert the commit. The next update puts the old hook back.
- LIVE: on with the installation

### Seen before

- **Searched:** both copies of the hook, its tests, the check that it calls, what has landed on these files, and open changes.
- **Found:** the check it calls already treats letters between sessions apart; that comes later and does not help here.
- **Differs:** nothing prior differs.

### Constitution check

One completed run, 113 standards, three possible points, all answered here; the code stays.

- **Can a harmless command still be stopped?** Yes. A command that prints or talks about a message address without writing a file is still taken for a message, as before. This change makes such stops rarer and adds none. The order was: if the two cannot be told apart safely, the check wins.
- **Does the search prove that a command sends?** No, and it does not claim to. It decides only whether the text is checked first. What is taken out of the search is the content written into a file, and only when nothing in the same command can run that file or send it. In doubt the text stays in. The ways of sending that the search never knew are the same before and after.
- **Are other programs protected in another way?** The check is installed for Claude Code and Codex, and both get the change. Gemini CLI does not have it, before and after. Bringing it there is a change of its own and would not belong in this repair.

### Framework generality

The same for claude-code and codex-cli: both use the installed hook. gemini-cli does not use it, before and after.

## Member: Open the project or conversation that needs a reply

- **Harm:** a project reminder and a check-in reminder could both open the same general list of conversations.
- **Smallest change:** use the existing chat link reader and project link builder, and show the existing Check in button for a check-in without a conversation.
- **Left out on purpose:** which requests are shown, the work board, permissions, the check-in confirmation and the contents of every conversation.

### Summary of the change

The dashboard uses a specific project, conversation or check-in control instead of the general list.

### Decision-point inventory

The existing chat parser determines whether a conversation can open. The project key identifies the work board row. No permissions are decided here.

### 1. Over-block

A bare app conversation identifier can now open its chat. The existing parser still checks its format.

### 2. Under-block

No destination skips sign-in or confirmation. Opening a check-in never submits the form.

### 3. Level-of-abstraction fit

Simplest sound route: reuse the destination parsers and the card already displayed in Conversations.

### Framework generality

The same links apply to every engine. No model is involved.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The owner filter still decides which rows appear. A combined decision card still opens the card and keeps its chat link where available.

### 6. External surfaces

The links in Needs you and Conversations change. Existing names and access checks remain.

### 6b. Operator-surface quality

The reminder names the project before the person opens it. The destination shows the same project title. When no conversation is available for a check-in, the button remains visible without a second link to the list.

#### Agent proposes, operator approves

The link opens a destination. It cannot send a reply, check in, restart work or answer a request. The existing Check in button still asks for confirmation.

### 6c. Delight the user

1. Clear visual hierarchy. The requested project opens with its title, status and goal together.
2. One obvious next action. The existing Open details link leads to the named project. A check-in without a conversation has just the Check in button.
3. Calm spacing and type. The same list spacing and project details are used at both widths.
4. No internal ids or raw formatting. The key is part of the link and the label is the project name.
5. Polish matched across surfaces. A tap and a click open the same row.

Chrome rendered the dashboard components with example data and an unlinked browser. Both pictures at each width follow a tap on the first project. This isolated example includes a check-in reminder that the current owner filter normally leaves on Conversations. No live account was used.

Phone

- Before: upgrades/side-effects/shots/open-the-request/before-390.png

![Before: Conversations opens at browser setup. Phone](shots/open-the-request/before-390.png)

- After: upgrades/side-effects/shots/open-the-request/after-390.png

![After: The Garden calendar project opens on the work board. Phone](shots/open-the-request/after-390.png)

Computer

- Before: upgrades/side-effects/shots/open-the-request/before-1280.png

![Before: Conversations opens at browser setup. Computer](shots/open-the-request/before-1280.png)

- After: upgrades/side-effects/shots/open-the-request/after-1280.png

![After: The Garden calendar project opens on the work board. Computer](shots/open-the-request/after-1280.png)

### 7. Multi-machine posture

No synchronization changes. The same dashboard files serve each machine. A destination can still refuse access.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Both views use the same destination. On December 26, Chrome opened the matching project at 390 and 1280 pixels in the example. Previously both taps opened Conversations.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. This change navigates only when the person follows a link.

### Evidence pointers

tests/integration/needs-owner-admission-replay-fidelity.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-chief-of-staff-needs.test.ts, tests/unit/needs-owner-source-adapters.test.ts. On December 26, Chrome opened the matching project at 390 and 1280 pixels in the example. Previously both taps opened Conversations.

### Seen before

- **Searched:** the owner filter, links in the shared list, the Conversations card and the work board.
- **Found:** project links already open a single row. GET /chief-of-staff supplies conversationKey, with no separate project key (ChiefOfStaffLoop.ts:1241). The board assigns that value to key in workProjectsRoutes.ts:395 and 405. The owner filter hides check-in reminders in the strip but Conversations can still show them.

### Constitution check

One run checked 113 standards and found one issue about live verification.

- Live-User-Channel Proof Before Done. The browser checks used invented requests. They show how links resolve, not what a signed-in person has seen. After installation, check a real request through the owner filter and the resulting destination before marking this finished. If no such request is present, keep that check open. Do not submit a reply or a check-in for the test.
- A read-only comparison of the two installed routes confirmed that each tracked conversation identifier matched a project key. This verifies the mapping only. It does not establish that the new links are installed.

### Second-pass review

**Reviewer:** Independent operations reviewer
**Verdict:** PASS on the code and the four dashboard pictures. The reviewer found a count that still implied every request had a Chief of Staff conversation. The revised count names no destination. A browser test checks the missing-conversation case. The reviewer confirmed the project identifier is the same on both routes.

The final comparison confirmed the combined check-in row now expects the Check in destination. The distinct attention item still keeps its own destination.

The reviewer opened before-390.png and after-390.png on the phone layout, then before-1280.png and after-1280.png on the desktop layout. At both widths the tap used to return to Conversations and now opens the matching project.

Tier 1. Runtime file: dashboard/console/needs-model.js and dashboard/console/chats.js. Test file: tests/integration/needs-owner-admission-replay-fidelity.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-chief-of-staff-needs.test.ts, tests/unit/needs-owner-source-adapters.test.ts.

- **Harm removed.** A project reminder and a check-in reminder could both open the same general list of conversations.
- **Smallest change.** Use the existing chat link reader and project link builder, and show the existing Check in button for a check-in without a conversation.
- **Left out on purpose.** Which requests are shown, the work board, permissions, the check-in confirmation and the contents of every conversation.
- **Over-block and under-block.** The chat reader rejects addresses the destination cannot open. A project key still opens the board.
- **Failure.** When a chat address is absent the project key can still identify its row. A missing project and chat identity cannot identify a specific project.
- **Does the server wait?** No new request or wait.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No synchronization changes. The same dashboard files serve each machine. A destination can still refuse access.
- **External surfaces.** The links in Needs you and Conversations change. Existing names and access checks remain.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation.

### Seen before

- **Searched:** the owner filter, links in the shared list, the Conversations card and the work board.
- **Found:** project links already open a single row. GET /chief-of-staff supplies conversationKey, with no separate project key (ChiefOfStaffLoop.ts:1241). The board assigns that value to key in workProjectsRoutes.ts:395 and 405. The owner filter hides check-in reminders in the strip but Conversations can still show them.

### Constitution check

One run checked 113 standards and found one issue about live verification.

- Live-User-Channel Proof Before Done. The browser checks used invented requests. They show how links resolve, not what a signed-in person has seen. After installation, check a real request through the owner filter and the resulting destination before marking this finished. If no such request is present, keep that check open. Do not submit a reply or a check-in for the test.
- A read-only comparison of the two installed routes confirmed that each tracked conversation identifier matched a project key. This verifies the mapping only. It does not establish that the new links are installed.

### Framework generality

The same links apply to every engine. No model is involved.

## Member: A pile of work that stands still says so

- **Harm:** a queue with open items and nothing done for a week was called "holding". The page showed it in the healthy colour and said that every pile was keeping up.
- **Smallest change:** one new verdict, stands-still, takes the place of holding when work was open at the start of a window of at least seven days, work is open now, and nothing was completed in between.
- **Left out on purpose:** how arrivals and completions are counted, every other verdict and its order, the speeding up of the sorting rounds, and the notices. The guide text for agents in PostUpdateMigrator.ts still lists only the older words.

### Summary of the change

classifyVerdict returns stands-still in place of holding when a window of at least seven days began with open work, ends with open work and saw no completion. The pages, the reader of other machines and the capability text know the word. Tier 1.

### Decision-point inventory

The verdict is information. It starts no work, blocks nothing and gives no permission.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A queue with a single completion in the week still reads as holding, even when that is very little. A queue whose work waits for a person can also read as standing still; that is true, and it is no blame. Up to a fifth of the hours may be unmeasured, so nothing got done means that nothing was measured as done, as with holding until now.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that names the verdict; the pages only learn the word.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. No model is involved.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A notice that is already open stays open, because standing still is no recovery. No new notice is raised. The 24-hour count of a queue that was behind does not start again while it stands still, so a notice can come sooner if it falls behind again. The sorting rounds are sped up only for a queue that falls behind, as before.

### 6. External surfaces

The Pace card under Work, the pace line of the maturation page and the pace page of the phone app say "standing still".

### 6b. Operator-surface quality

The card names each pile in plain words and says what is wrong with it. It shows no internal word: the verdict itself is never printed.

#### Agent proposes, operator approves

The card only informs. It has no button and starts nothing.

### 6c. Delight the user

1. Clear visual hierarchy. The first sentence says how many piles stand still.
2. One obvious next action. The pile that needs a look carries the attention colour; the others stay calm.
3. Calm spacing and type. The card keeps its layout at both widths.
4. No internal ids or raw formatting. Only the names of the piles and plain numbers.
5. Polish matched across surfaces. The dashboard card and the phone page use the same words.

Chrome rendered the real card with made-up piles and no server behind it.

Phone

- Before: upgrades/side-effects/shots/a-queue-that-stands-still/before-390.png

![Before: two piles where nothing got done look healthy. Phone](shots/a-queue-that-stands-still/before-390.png)

- After: upgrades/side-effects/shots/a-queue-that-stands-still/after-390.png

![After: the page says two piles are standing still. Phone](shots/a-queue-that-stands-still/after-390.png)

Computer

- Before: upgrades/side-effects/shots/a-queue-that-stands-still/before-1280.png

![Before: two piles where nothing got done look healthy. Computer](shots/a-queue-that-stands-still/before-1280.png)

- After: upgrades/side-effects/shots/a-queue-that-stands-still/after-1280.png

![After: the page says two piles are standing still. Computer](shots/a-queue-that-stands-still/after-1280.png)

### 7. Multi-machine posture

Each machine measures its own queues, as before. A machine that still runs an older version shows "can't tell yet" for the new word when it reads another machine.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A pile where nothing happens no longer looks healthy. On 26 December 2026 the installed route called a queue "holding" that had open items and no completion in its full window of seven days, with every hour measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored. The saved verdict changes after two readings, like every other verdict.

### Evidence pointers

tests/unit/queue-pace.test.ts, tests/unit/console-pace.test.ts, tests/unit/mobile-native-console-pages.test.ts, tests/integration/queue-pace-route.test.ts, tests/e2e/queue-pace-alive.test.ts. On 26 December 2026 the installed route called a queue "holding" that had open items and no completion in its full window of seven days, with every hour measured.

### Seen before

- **Searched:** the verdict code, both pages that show it, the reader of answers from other machines, what landed on these files, and open changes.
- **Found:** the Pace card already wrote a plain line for such a pile, but the verdict, the colour and the summary still said healthy.
- **Differs:** the line covered only a queue where nothing came in either.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named four points.

- **Live proof.** The pictures use made-up piles, and the installed route showed only the fault. After installation the installed route and the real card are read once: a queue with open items and nothing done for a week must read as standing still. Until then this is not called finished.
- **A warning needs a path.** The card names the pile and gives no button. That was already so for a pile that falls behind, and this change does not end it: it makes a true state visible that was called healthy. The lines stay plain information and ask the person for nothing. A link from a pile to its work would be a change of its own.
- **At a glance.** The order and the form of the card are unchanged: a dot for each pile and one short sentence on top. The words "standing still" carry the meaning as well, so the colour is not the only sign.
- **Who sees it.** The same people as before, behind the same sign-in. The card shows names of piles and counts, no content and no names of people, and this change opens no new way to it.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** PASS on the code and the four pictures

- The seven days are measured as time in both kinds of window, also where a window is made of three reviews. Work must be open at the start and now, with nothing completed.
- Falling behind, shrinking by exits, unknown and owner not serving are decided before it.
- A notice is neither raised nor cleared by the new word. A notice that was open stays open, because a queue with nothing done has not recovered.
- Two limits were asked for in the text and stand there: the 24-hour count does not start again, and up to a fifth of the hours may be unmeasured.
- The reviewer opened before-390.png, after-390.png, before-1280.png and after-1280.png. Before, every dot is calm and the card says that every pile is keeping up, while two lines show nothing done. After, the card says that two piles are standing still, and exactly these two lines carry the attention colour.

Tier 1. Runtime file: src/monitoring/QueuePace.ts, src/server/queuePaceRoutes.ts, src/server/mobileConsolePagesRoutes.ts, src/server/CapabilityIndex.ts and dashboard/console/pace-model.js. Test file: tests/unit/queue-pace.test.ts, tests/unit/console-pace.test.ts, tests/unit/mobile-native-console-pages.test.ts, tests/integration/queue-pace-route.test.ts, tests/e2e/queue-pace-alive.test.ts.

- **Harm removed.** A queue with open items and nothing done for a week was called "holding". The page showed it in the healthy colour and said that every pile was keeping up.
- **Smallest change.** One new verdict, stands-still, takes the place of holding when work was open at the start of a window of at least seven days, work is open now, and nothing was completed in between.
- **Left out on purpose.** How arrivals and completions are counted, every other verdict and its order, the speeding up of the sorting rounds, and the notices. The guide text for agents in PostUpdateMigrator.ts still lists only the older words.
- **Over-block and under-block.** None known.
- **Failure.** When too few hours were measured, the answer stays "can't tell yet", as before.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine measures its own queues, as before. A machine that still runs an older version shows "can't tell yet" for the new word when it reads another machine.
- **External surfaces.** The Pace card under Work, the pace line of the maturation page and the pace page of the phone app say "standing still".
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation.

### Seen before

- **Searched:** the verdict code, both pages that show it, the reader of answers from other machines, what landed on these files, and open changes.
- **Found:** the Pace card already wrote a plain line for such a pile, but the verdict, the colour and the summary still said healthy.
- **Differs:** the line covered only a queue where nothing came in either.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named four points.

- **Live proof.** The pictures use made-up piles, and the installed route showed only the fault. After installation the installed route and the real card are read once: a queue with open items and nothing done for a week must read as standing still. Until then this is not called finished.
- **A warning needs a path.** The card names the pile and gives no button. That was already so for a pile that falls behind, and this change does not end it: it makes a true state visible that was called healthy. The lines stay plain information and ask the person for nothing. A link from a pile to its work would be a change of its own.
- **At a glance.** The order and the form of the card are unchanged: a dot for each pile and one short sentence on top. The words "standing still" carry the meaning as well, so the colour is not the only sign.
- **Who sees it.** The same people as before, behind the same sign-in. The card shows names of piles and counts, no content and no names of people, and this change opens no new way to it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. No model is involved.
