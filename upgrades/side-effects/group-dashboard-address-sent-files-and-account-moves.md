# Side-Effects Review — Group: the agent address opens the dashboard, sent files stand in the history, and an account move waits for a typed message

**Version / slug:** `group-dashboard-address-sent-files-and-account-moves`

**Change class:** correction — corrects: observed: the agent address returned an error and Messages to you opened with the number of delayed messages; on 26 December 2026 a project that had just sent a picture into its conversation was still shown as quiet since the day before, because a sent file left no row in the message record; on 26 December 2026 a message between two agents was marked delivered, stood unsent in the input box, and was lost when an account move closed the window 22 seconds later — surface: dashboard entry and message records and the message record of a Telegram conversation, and the last message read from it and messages that arrive just before a session is moved to another account

1. **Harm, one per member:** (1) On 26 December 2026 the bare address of an agent answered a browser with an error. On the page Messages to you one delayed message took the place of the title, locked and unlocked, and the link to the message log stood at the end. (2) A text an agent sends leaves a row in the message record; a picture or another file left none. A project that had just sent a picture was still shown as quiet since the day before. Seen on 26 December 2026. (3) A message typed while a session finishes its last command can stand unsent for some seconds. The session already reads idle then, and an account move closed the window with the message in it. Seen once, on 26 December 2026.
2. **Smallest change:** (1) Exactly the address without a path leads to the dashboard, and the existing link to the message log moves before the delivery details. (2) After Telegram has confirmed the file, the function that sends files writes one row: the kind and the caption. (3) The two places that type text into a session remember the time for one minute, and an account move treats the session as busy that long. Three runtime files.
3. **Left out:** (1) Signing in, the pairing page, what a message says, how messages are delivered, and saved dashboard links. (2) How a file is sent and to whom, and every limit on sending. A running server that did not send the file itself reads the new row only after its next start. (3) Reading the input box itself, and restarts on the same account.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A redirect for exactly the bare address; on Messages to you the title stays and the message log stands before the delays | group-dashboard-address-sent-files-and-account-moves.md | upgrades/side-effects/dashboard-address-sent-files-and-account-moves.eli16.md |
| One row with kind and caption after a confirmed send; the copy of a person's own photo still leaves none | group-dashboard-address-sent-files-and-account-moves.md | upgrades/side-effects/dashboard-address-sent-files-and-account-moves.eli16.md |
| An account move treats a session as busy for one minute after a text was typed into it; three runtime files | group-dashboard-address-sent-files-and-account-moves.md | upgrades/side-effects/dashboard-address-sent-files-and-account-moves.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen on 26 December 2026, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A move of an idle session can come up to one minute later, and a move by hand can be refused as busy for that minute; trying again is enough.
2. **Under-block:** Only a GET of exactly the bare address is redirected; other methods and paths keep their answer. A locked record still needs the unlock. The row is marked as automatic and does not say which session sent the file. If Telegram confirms a send without a message number, no row is written. The question stands inside the existing check before a move, which is off on ordinary installations. A text typed directly into the window, one that stands unsent for longer than a minute, and the first minute after a server restart are not covered.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The redirect is temporary and not cached, and saved links keep their pages. The copy of a photo that a person sent from the app is known by its verified envelope and is not counted twice. The refusal and the waiting are the ones that exist for a busy session; the repair of a stuck session stays exempt.
6. **External surfaces:** the bare address answers with a redirect to the dashboard, and Messages to you shows the message log before the delays; one more row in the message history after a sent file, and with it a truthful time of the last message; the time of an account move, by up to one minute.
7. **Multi-machine posture:** machine-local by design, as in the members' records: each machine serves its own pages, writes the row of a file it sent itself, and moves only its own sessions.
8. **Rollback cost:** revert the commit, or one member's files. No migration; rows already written stay and are ordinary rows.

## Framework generality

The pages and the message history belong to the server. The time of a typed text is noted for every session in the same way (claude-code, codex-cli, gemini-cli).

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Dashboard: without the change exactly four of the new cases fail, as planned: the title locked and unlocked, and the bare address in the integration and the end-to-end test. With it, joined with main of 26 December, 1276 unit, 117 integration and 200 end-to-end cases pass; one is skipped, because it needs Linux and a live video test.
- Files: without the change exactly one of the 57 cases of the two test files fails, the one that expects a row; with it, joined with main of 26 December, 646 unit, 152 integration and 77 end-to-end cases pass, none skipped. The cases use the real adapter and its real record file, with a stand-in for the network: one photo, two files together, the verified copy of a person's own photo, a refused send, and a file that was only noted quietly.
- Account move: six new cases; without the change exactly four of the 31 cases of the file fail, as planned. With it, joined with main of 26 December, 514 unit, 59 integration and 8 end-to-end cases pass. The session, its idle state and the clock are stand-ins.

## 6b. Operator-surface quality

New is one row on the page Messages to you, which opens the existing message log.

## 6c. Delight the user

The agent address opens the dashboard, and the message log is the first thing on Messages to you.

Before: upgrades/side-effects/shots/dashboard-entry-and-messages/before-390.png
After: upgrades/side-effects/shots/dashboard-entry-and-messages/after-390.png
Before: upgrades/side-effects/shots/dashboard-entry-and-messages/before-1280.png
After: upgrades/side-effects/shots/dashboard-entry-and-messages/after-1280.png
Before: upgrades/side-effects/shots/dashboard-entry-and-messages/before-390-locked.png
After: upgrades/side-effects/shots/dashboard-entry-and-messages/after-390-locked.png
Before: upgrades/side-effects/shots/dashboard-entry-and-messages/before-1280-locked.png
After: upgrades/side-effects/shots/dashboard-entry-and-messages/after-1280-locked.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. An account move that finds a text typed within the last minute takes the existing way for a busy session.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the dashboard entry, 113 standards, no finding, one run for the message record, 113 standards, four points, answered in the record, one run for the account move, five points in three groups, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the page), each one opened:** upgrades/side-effects/shots/dashboard-entry-and-messages/before-390.png, upgrades/side-effects/shots/dashboard-entry-and-messages/after-390.png, upgrades/side-effects/shots/dashboard-entry-and-messages/before-1280.png, upgrades/side-effects/shots/dashboard-entry-and-messages/after-1280.png, upgrades/side-effects/shots/dashboard-entry-and-messages/before-390-locked.png, upgrades/side-effects/shots/dashboard-entry-and-messages/after-390-locked.png, upgrades/side-effects/shots/dashboard-entry-and-messages/before-1280-locked.png, upgrades/side-effects/shots/dashboard-entry-and-messages/after-1280-locked.png. The pictures before show the number of delayed messages as the title and a small link at the end. The pictures after show the title "Messages to you", then the message log, then the delay; when the records are locked, the unlock stands first, then the log, then the delay. Only a made-up conversation is in them.

## Member: The agent address opens the dashboard, and Messages to you puts the message log first

- Harm and count: two ways to reach the dashboard were confusing on 26 December. The bare address returned 401 or 404. One delayed message displaced the title on both the locked and unlocked page.
- Smallest change: use the existing dashboard entry routes and move the existing log link ahead of the delivery summary.
- Left out: authentication, the pairing page, message content, delivery logic and saved dashboard links are unchanged.

### Decision points

Only a GET whose path is exactly / redirects to the fixed relative /dashboard address. The first hop discards the query and the second opens the console. HEAD and POST continue to the existing middleware. A saved dashboard query still opens the legacy page. The message page offers unlock when required, then the log. The public delay summary cannot unlock a record. Failed reads still show a reason. The protected list stays hidden until its own check succeeds.

### Self-action

unbounded-self-action: none. Neither correction submits a form, retries a message or authorizes a user.

### Signal vs authority

No authority added (docs/signal-vs-authority.md). Delivery state informs the reader. Only the existing server checks decide access.

### Interactions

The redirect is temporary and uncached. Direct pairing and legacy links retain their handlers. The log uses the original legacy route. A link styled as a card must not cause the unlocked page to skip its next refresh, so the log uses a neutral section and only the unlock prompt uses the attention card.

### External surfaces

A browser can reach the public shell from the root. A client probing GET / sees a redirect instead of an error. API responses and message permissions are unchanged.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. The page names the log before delays.
2. **Zero raw internals as primary content?** Yes. The link explains what the log shows.
3. **Destructive actions de-emphasized?** No destructive actions.
4. **Plain language and phone width?** The link fits at 390 pixels. Both locked and unlocked views retained the delay information.

### 6c. Delight the user (Delight the User standard)

Chromium rendered the shipped page module with one sample delay. The count occupied the title before. The log now comes first and the delay is still visible. Separate locked checks showed no protected row.

- Before: upgrades/side-effects/shots/dashboard-entry-and-messages/before-390.png
- After: upgrades/side-effects/shots/dashboard-entry-and-messages/after-390.png
- Before: upgrades/side-effects/shots/dashboard-entry-and-messages/before-1280.png
- After: upgrades/side-effects/shots/dashboard-entry-and-messages/after-1280.png

- Before: upgrades/side-effects/shots/dashboard-entry-and-messages/before-390-locked.png
- After: upgrades/side-effects/shots/dashboard-entry-and-messages/after-390-locked.png
- Before: upgrades/side-effects/shots/dashboard-entry-and-messages/before-1280-locked.png
- After: upgrades/side-effects/shots/dashboard-entry-and-messages/after-1280-locked.png

### Simplest robust route

simplestRobustRoute: this is it. Reuse the existing public shell and log. No new data source or authentication exception is needed.

### Team posture

The same checks protect each person's records. The public page contains no additional private data.

### Multi-machine posture

Each machine serves its installed pages. No state is copied and no replication is required.

### Rollback cost

Revert and reload. There is no data migration.

### Seen before

- **Searched:** dashboard entry routes, message page, tests, current main and open changes checked by Turns and Throughput.
- **Found:** /dashboard already opens the console. The log link already existed at the end of the unlocked page.
- **Differs:** this group fixes discovery at the bare address and the order in Messages to you.

### Evidence

- Without the change, with the new cases, joined with main on 26 December: exactly four cases fail, as planned. Two unit cases show the delay as the title, locked and unlocked; one integration case and one end-to-end case get 401 instead of the redirect.
- With the change, joined with main on the same day, 91 test files: 1276 unit, 117 integration and 200 end-to-end cases pass. One end-to-end case is skipped, because it needs Linux and a live video test.
- The type check of the program is clean. The browser pages have no types of their own.

### Constitution check

One run on 26 December checked 113 standards and raised no findings. After the review the message log gained a neutral style and spacing. The loading label and the People settings specification now match the page.

### Second-pass review

**Reviewer:** Identity and Security Levels for the redirect, Ladder Operations for the code and the pictures. Neither wrote the change.

Identity and Security Levels read the redirect and its tests on 26 December and approved the fixed destination, exact method and path, both hops and protected routes. The review covered the redirect only.

Ladder Operations reviewed the code and pictures independently. The review requested a quiet link with space from the unlock prompt, a consistent loading label and a matching specification. The revised code passed the second review.

Before, before-390.png and before-1280.png showed a delay as the title. After, after-390.png and after-1280.png put the log first. In before-390-locked.png and before-1280-locked.png the count led the locked page. In after-390-locked.png and after-1280-locked.png the unlock prompt and the log are separate. Operations checked all four revised after pictures.

### Framework generality

The dashboard belongs to the server and is the same for every engine of a session (claude-code, codex-cli, gemini-cli).

## Member: A file your agent sent stands in the message record

- **Harm:** a text message an agent sends leaves a row in the message record. A picture or another file left none. So a project that had sent a picture was still shown as quiet since the day before, and a session that read the history did not find the picture. Seen on 26 December 2026: the picture was sent by a small separate program that used the installed Telegram part of Instar.
- **Smallest change:** after Telegram has confirmed the file, the same function writes one row: the kind of file and its caption. The copy of a photo that a person sent from the app gets none, as before, because that message is in the record already.
- **Left out on purpose:** how a file is sent, and to whom; every switch and every limit on sending; the rows of text messages. Deliberately left out: a running server keeps the last message of each conversation in memory. If another program on the same computer sends the file, the running server sees the row only after its next start. Looking at the file at every reading would be too much for a case seen once.

### Summary of the change

TelegramAdapter.sendMediaToTopic appends one row after a confirmed send, through the same private function as a text. The row holds the first message number, the kinds of the files as the sender gave them, and the caption. It is skipped when the call runs inside a verified envelope for the copy of a person's own message.

### Decision-point inventory

One: is this the copy of a person's own message? It is answered from the verified envelope that already travels with that copy. A plain field without the verification counts for nothing.

### 1. Over-block

None is added. The same files are sent as before.

### 2. Under-block

A file sent by another program is seen by a running server only after its next start. The row is marked as automatic, as for a text without a named author; it does not say which session sent the file. It is stored as not written by the user, so a reader must not take it for the word of the owner. If Telegram confirms a send without any message number, no row is written, because a row needs one.

### 3. Level-of-abstraction fit

Simplest sound route: the one function every file goes through, so that no caller has to remember it.

### Framework generality

The same for every engine: the row is written by the server code that sends the file.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Several waiting changes touch the same file at other places; the joining is tried before publication.

### 6. External surfaces

One more row in the message history after a sent file, and with it a truthful time of the last message.

### 7. Multi-machine posture

The row is written on the machine that sent the file, in the record of that agent, as for text. A file is never handed to another machine for sending.

### 8. Rollback cost

Revert the commit. Rows that were written stay and are ordinary rows.

### Conclusion

A sent file is in the message record like a sent text. The copy of a person's own photo is still not counted twice. After the installation the next picture an agent sends with the installed Telegram part is looked up once in the message record: one row with its caption. A photo sent from the app must still stand there once. Nothing is sent for this.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or further try is added.

### Evidence pointers

tests/unit/mobile-media-to-platform.test.ts, tests/unit/notification-selectivity.test.ts. After the installation the next picture an agent sends with the installed Telegram part is looked up once in the message record: one row with its caption. A photo sent from the app must still stand there once. Nothing is sent for this.

### Seen before

- **Searched:** every caller of the function that sends files, the ways a row gets into the message record, the place that reads the last message, open pull requests and waiting changes.
- **Found:** the function was built only for the copy of a photo a person sent from the app, and that copy rightly has no row. It returned before any row was written, for every caller.
- **Set aside:** a second look at the record file by the running server, as described under what was left out.
- **Differs:** nothing. The row has the form of every other sent message.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named four points; all are answered here.

- **Cross-Store Coherence Is an Invariant, and One Agent, Many Sessions.** True for one case, and named openly: when a separate program sends the file, the running server shows the older last message until its next start. That gap exists today for every row such a program writes; this change does not widen it, and it ends the larger gap in which there was no row at all. The reader of the meaning decided to leave the second look out, because it would go into a function that many readings pass through, for a case seen once. A session that reads the record file itself sees the row at once.
- **Nothing that mattered is silently lost.** A confirmed send without any message number was not seen and is not how Telegram answers. A row without its number could neither be found again nor kept from being written twice, so none is written. The paper names it.
- **Telegram Message Origin Is Mandatory.** The origin of a send is recorded elsewhere, before it leaves, by the store that every send passes through where it is switched on; this change does not touch it. The row in the message history uses the same mark as a text without a named author. A name for the sending session would need a new parameter at every caller and is not part of this correction.

### Second-pass review

**Reviewer:** echo-ladder-operations for the code, echo-jobs-projects-and-one-source-of-truth for the meaning; none of them the author
**Verdict:** PASS on the code

- Meaning, read on 26 December 2026 on head 5ed1cf59: PASS. One row after a confirmed send, one row for several files, the kind as the sender gave it. The reader decided that the second look at the record by a running server stays out, and asked that this limit is named openly.
- Code, read on 26 December 2026 on head 5ed1cf59: PASS. The row is written only after a confirmed send, the verified copy is known by its envelope and not by a bare field, and a failed write of the row cannot turn a sent file into a failed one. The reader asked for one line in the paper: the row is not the word of the owner.

Tier 1. Runtime file: src/messaging/TelegramAdapter.ts. Test file: tests/unit/mobile-media-to-platform.test.ts, tests/unit/notification-selectivity.test.ts.

- **Harm removed.** A text message an agent sends leaves a row in the message record. A picture or another file left none. So a project that had sent a picture was still shown as quiet since the day before, and a session that read the history did not find the picture. Seen on 26 December 2026: the picture was sent by a small separate program that used the installed Telegram part of Instar.
- **Smallest change.** After Telegram has confirmed the file, the same function writes one row: the kind of file and its caption. The copy of a photo that a person sent from the app gets none, as before, because that message is in the record already.
- **Left out on purpose.** How a file is sent, and to whom; every switch and every limit on sending; the rows of text messages. Deliberately left out: a running server keeps the last message of each conversation in memory. If another program on the same computer sends the file, the running server sees the row only after its next start. Looking at the file at every reading would be too much for a case seen once.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: none, nothing is let through that was held before.
- **Failure.** If the row cannot be written, the existing report of a failed write is made and the send still counts as done, as for text.
- **Does the server wait?** No new wait. One line is appended to a file, as after every text message.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The row is written on the machine that sent the file, in the record of that agent, as for text. A file is never handed to another machine for sending.
- **External surfaces.** One more row in the message history after a sent file, and with it a truthful time of the last message.
- **Rollback.** Revert the commit. Rows that were written stay and are ordinary rows.

### Seen before

- **Searched:** every caller of the function that sends files, the ways a row gets into the message record, the place that reads the last message, open pull requests and waiting changes.
- **Found:** the function was built only for the copy of a photo a person sent from the app, and that copy rightly has no row. It returned before any row was written, for every caller.
- **Set aside:** a second look at the record file by the running server, as described under what was left out.
- **Differs:** nothing. The row has the form of every other sent message.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named four points; all are answered here.

- **Cross-Store Coherence Is an Invariant, and One Agent, Many Sessions.** True for one case, and named openly: when a separate program sends the file, the running server shows the older last message until its next start. That gap exists today for every row such a program writes; this change does not widen it, and it ends the larger gap in which there was no row at all. The reader of the meaning decided to leave the second look out, because it would go into a function that many readings pass through, for a case seen once. A session that reads the record file itself sees the row at once.
- **Nothing that mattered is silently lost.** A confirmed send without any message number was not seen and is not how Telegram answers. A row without its number could neither be found again nor kept from being written twice, so none is written. The paper names it.
- **Telegram Message Origin Is Mandatory.** The origin of a send is recorded elsewhere, before it leaves, by the store that every send passes through where it is switched on; this change does not touch it. The row in the message history uses the same mark as a text without a named author. A name for the sending session would need a new parameter at every caller and is not part of this correction.

### Framework generality

The same for every engine: the row is written by the server code that sends the file.

## Member: An account move waits while a message may still stand unsent

- **Harm:** a message that is typed while a session finishes its last command can stand unsent in the input box for some seconds. The session already reads idle then. An account move closed the window in that moment, and the message was lost while its record still said "delivered". Seen once, on 2026-12-26. Counted from the server log over the 20 hours before: 14 moves or restarts, 9 messages in the 95 seconds before one of them, 1 lost.
- **Smallest change:** the two places that type text into a session now remember the time for one minute, and an account move treats the session as busy that long. What happens to a busy session is unchanged. No setting removes the fault, and none is added.
- **Left out on purpose:** reading the input box itself, which would be a second mechanism. Also left out: restarts on the same account, which a person or a recovery asks for on purpose.

### Summary of the change

A message typed while a session finished its last command was marked delivered, stood unsent in the input box, and was lost when an account move closed the window 22 seconds later. A move now reads a session as busy for one minute after a text was typed into it. Tier 1, three runtime files.

### Decision-point inventory

`whether an account move goes ahead just after a text was typed` — invariant; basis: irreversible-consequence; evidence: a message that stands unsent in a window is lost when the window closes, while a move that comes a minute later loses nothing.

### What happens in both cases

Before: an account move closed an idle session at once, also seconds after a message was typed into it. After: within one minute of a typed text the move is answered with "busy, try again", or waits when the account is full. Without a recent text it goes at once, as before.

### 1. Over-block

A move of an idle session can come up to one minute later than before. A move away from a full account waits inside the grace it already has, and goes when that is over.

### 2. Under-block

The question is asked inside the existing check before a move. That check is off on ordinary installations and in practice mode; there a move closes the window as before. Also not covered: a text that a person types directly into the window, a message in the moment between the check and the stop, and the first minute after a server restart. A text that stands unsent for longer than a minute is not protected. The existing watch for stuck text presses Enter after about 20 seconds without activity. A move away from a full account that has used up its grace goes ahead as before.

### 3. Level-of-abstraction fit

The time is noted at the two places that type text into a session: one for people and the server, one for messages between sessions. The decision stays in the one check that every restart passes before it stops a session.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The refusal and the waiting are the ones that exist for a busy session, with their own limits and records. Recovery of a stuck session stays exempt. An optional move that is held only by the new question writes no row of its own and has no ceiling: the hold ends one minute after the last typed text.

### 6. External surfaces

The time of an account move, by up to one minute. A move by hand can be refused as busy for up to a minute after a text; trying again is enough. The refusal is the existing one for a busy session.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; an account move can come up to one minute later

### 7. Multi-machine posture

The same on every machine: a session is typed into, stopped and moved to another account only on the machine it runs on. The times are kept in memory; after a server restart nothing is remembered, and a move then behaves as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, five possible violations, in three groups.

- **Bug-Fix Evidence Bar.** Right, and corrected: the public sentence said that such a message is no longer lost. It now says that a move gives it a minute to go in. The limits are named above.
- **Judgment Within Floors, Signal vs. Authority, Verify the State, Not Its Symbol.** Right as a description: the time of typing stands in for "not submitted yet". Kept, because the time can only put a move off, never start one or stop it for good. The minute is the time that the existing watch for stuck text needs (about 20 seconds without activity, checked every 10 seconds, then one press of Enter) with room to spare. Reading the input box would be exact, but it is a second mechanism that depends on how each program draws its screen.
- **Accepted Intake Must Drain.** Right for a move away from a full account whose grace is over, and for a text that stands unsent for longer than a minute. Both are as before and are named under "Under-block". This change closes the case that was seen.

### Conclusion

A message typed just before an account move has time to go in. The next count of messages before moves is the live proof.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing new. No registered class names this fault.

### Evidence pointers

tests/unit/session-refresh-work-gate.test.ts.

### Seen before

- **Searched:** the check that decides whether a session is busy, the watch for stuck text, open pull requests on the same files, and our own notes about messages lost at a restart.
- **Found:** the check reads the running turn and the helpers, and nothing about typed text; the watch for stuck text needs about 20 seconds without activity before it acts.
- **Differs:** neither keeps a window open for a message that was just typed.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading (2026-12-26), on the exact commit of this package. The first version was sent back: messages between sessions are typed in a second place and left no mark. That is repaired, with a case of its own. The reader asked for one sentence in the records (a move by hand can be refused for up to a minute, and trying again is enough), which is there.

Tier 1. Three runtime files: src/core/SessionRefresh.ts, src/core/tmuxLiteralSend.ts, src/messaging/messageDeliveryTmuxOps.ts. Test file: tests/unit/session-refresh-work-gate.test.ts.

- **Harm removed.** A message that is typed while a session finishes its last command can stand unsent in the input box for some seconds. The session already reads idle then. An account move closed the window in that moment, and the message was lost while its record still said "delivered". Seen once, on 2026-12-26. Counted from the server log over the 20 hours before: 14 moves or restarts, 9 messages in the 95 seconds before one of them, 1 lost.
- **Smallest change.** The two places that type text into a session now remember the time for one minute, and an account move treats the session as busy that long. What happens to a busy session is unchanged. No setting removes the fault, and none is added.
- **Left out on purpose.** Reading the input box itself, which would be a second mechanism. Also left out: restarts on the same account, which a person or a recovery asks for on purpose.
- **In both cases.** Before: an account move closed an idle session at once, also seconds after a message was typed into it. After: within one minute of a typed text the move is answered with "busy, try again", or waits when the account is full. Without a recent text it goes at once, as before.
- **Over-block.** A move of an idle session can come up to one minute later than before. A move away from a full account waits inside the grace it already has, and goes when that is over.
- **Under-block.** The question is asked inside the existing check before a move. That check is off on ordinary installations and in practice mode; there a move closes the window as before. Also not covered: a text that a person types directly into the window, a message in the moment between the check and the stop, and the first minute after a server restart. A text that stands unsent for longer than a minute is not protected. The existing watch for stuck text presses Enter after about 20 seconds without activity. A move away from a full account that has used up its grace goes ahead as before.
- **Layer and authority.** The time is noted at the two places that type text into a session: one for people and the server, one for messages between sessions. The decision stays in the one check that every restart passes before it stops a session. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The refusal and the waiting are the ones that exist for a busy session, with their own limits and records. Recovery of a stuck session stays exempt. An optional move that is held only by the new question writes no row of its own and has no ceiling: the hold ends one minute after the last typed text.
- **Multi-machine posture.** The same on every machine: a session is typed into, stopped and moved to another account only on the machine it runs on. The times are kept in memory; after a server restart nothing is remembered, and a move then behaves as before.
- **External surfaces.** The time of an account move, by up to one minute. A move by hand can be refused as busy for up to a minute after a text; trying again is enough. The refusal is the existing one for a busy session.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, five possible violations, in three groups.

- **Bug-Fix Evidence Bar.** Right, and corrected: the public sentence said that such a message is no longer lost. It now says that a move gives it a minute to go in. The limits are named above.
- **Judgment Within Floors, Signal vs. Authority, Verify the State, Not Its Symbol.** Right as a description: the time of typing stands in for "not submitted yet". Kept, because the time can only put a move off, never start one or stop it for good. The minute is the time that the existing watch for stuck text needs (about 20 seconds without activity, checked every 10 seconds, then one press of Enter) with room to spare. Reading the input box would be exact, but it is a second mechanism that depends on how each program draws its screen.
- **Accepted Intake Must Drain.** Right for a move away from a full account whose grace is over, and for a text that stands unsent for longer than a minute. Both are as before and are named under "Under-block". This change closes the case that was seen.

### Seen before

- **Searched:** the check that decides whether a session is busy, the watch for stuck text, open pull requests on the same files, and our own notes about messages lost at a restart.
- **Found:** the check reads the running turn and the helpers, and nothing about typed text; the watch for stuck text needs about 20 seconds without activity before it acts.
- **Differs:** neither keeps a window open for a message that was just typed.
