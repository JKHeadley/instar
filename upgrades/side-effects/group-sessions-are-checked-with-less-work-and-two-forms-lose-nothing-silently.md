# Side-Effects Review — Group: sessions are checked with less work, and two forms lose nothing silently

**Version / slug:** `group-sessions-are-checked-with-less-work-and-two-forms-lose-nothing-silently`

**Change class:** correction — corrects: observed: 5,052 terminal programs started by one part of the server in five minutes on 25 December 2026, which held it for 24 seconds; on 25 December 2026 "Make a card" on a message of 4,018 characters left out the last 18 without a word; on 25 December 2026, in a trial with made-up text, a second invite pasted while the first was being checked was thrown away — surface: the session check of the server and the form "Make a card" at a message and the form "I was sent one" on the page Other agents

1. **Harm, one per member:** (1) Every five seconds the session check started a small terminal program up to four times per running session: for the folder, the completion check, the screen and the process number. On 25 December 2026 that came to 5,052 starts in five minutes, which held the server for 24 seconds of that time. (2) A card holds at most 4,000 characters of what is needed. "Make a card" on a longer message fills in the first 4,000 and says nothing about the rest. Seen on 25 December 2026 with a message of 4,018 characters: the last 18 were gone. The end of a message often holds the date or the actual wish, so somebody can save half a request and not know it. (3) A person pastes an invite and taps "Check it". If they paste a second one while the first is being checked, a good answer empties the box, whatever is in it, and 0.9 seconds later the form closes, or another form that was opened meanwhile. Found by a trial on 25 December 2026; nobody has reported it.
2. **Smallest change:** (1) One start reads the folder, the process number and the last rows of up to 20 sessions, and each reader gets exactly the rows it got before. (2) The form says how many characters are missing, before anything is saved. An emoji of one sign on the border is left out whole instead of cut in half. (3) Only the invite that was checked is cleared. A newer one stays with its form, and the form says that it is not checked yet. Another form is not closed.
3. **Left out:** (1) the deeper reads of rare cases (age limit, usage limit, a stuck paste) and all callers that need the screen of this very moment stay single. (2) the limit of 4,000 characters, the title, "Done when", the PIN, the text that is sent for a message that fits, and the link from the card to its message. (3) the request that is sent, what the server checks, approving, declining, the PIN, making an invite, and the words when an invite cannot be used.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| An answer that is missing or more than two seconds old is replaced by the single read | group-sessions-are-checked-with-less-work-and-two-forms-lose-nothing-silently.md | upgrades/side-effects/sessions-are-checked-with-less-work-and-two-forms-lose-nothing-silently.eli16.md |
| The form names how many characters are missing, and no emoji of one sign is cut in half | group-sessions-are-checked-with-less-work-and-two-forms-lose-nothing-silently.md | upgrades/side-effects/sessions-are-checked-with-less-work-and-two-forms-lose-nothing-silently.eli16.md |
| Only the invite that was checked is cleared, and a newer one is said to be unchecked | group-sessions-are-checked-with-less-work-and-two-forms-lose-nothing-silently.md | upgrades/side-effects/sessions-are-checked-with-less-work-and-two-forms-lose-nothing-silently.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** If one session vanishes during the shared read, its whole group is read singly in that pass, as before. The note says how much is missing, not what. An emoji made of several signs can still lose a part. The note stays when the text is edited afterwards. While a newer invite or another form is open, the first invite shows at the top only after the next good check or a reload.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The question whether sessions are alive was joined earlier and stays as it is.
6. **External surfaces:** no new text for the session check; one more sentence in the form "Make a card" when a message is too long; one more sentence in the form "I was sent one" when a newer invite stands in it.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The shared read asks the terminal program only, for claude-code, codex-cli and gemini-cli sessions alike; the two forms do not depend on the program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The session check: without the change 35 of 36 cases of the test file pass and exactly the planned one fails; the second new case passes without it too and guards the single read of an old answer. With the change, joined with main, all 388 cases pass (345 unit, 24 integration, 19 end to end), none skipped.
- The form "Make a card": without the change 5 of 8 cases of the test file pass and exactly the three planned ones fail; with it all 234 cases of the 8 named files pass (208 unit, 5 integration, 21 end to end), none skipped.
- The form for an invite: without the change 3 of 6 cases of the test file pass and exactly the three planned ones fail; with it all 184 cases of the 6 named files pass (158 unit, 5 integration, 21 end to end), none skipped.

## 6b. Operator-surface quality

One more sentence in the form "Make a card" when a message is too long, and one in the form for an invite. No new button.

## 6c. Delight the user

A form that leaves something out says so before anything is saved. The pictures show both forms with made-up texts at 390 by 844 pixels.

Before: upgrades/side-effects/shots/a-card-says-when-the-message-was-too-long/before-390.png
After: upgrades/side-effects/shots/a-card-says-when-the-message-was-too-long/after-390.png
Before: upgrades/side-effects/shots/a-newer-invite-stays-in-the-form/before-390.png
After: upgrades/side-effects/shots/a-newer-invite-stays-in-the-form/after-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The session check runs as often as before and starts fewer programs.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the session check, two for the form, one for the form for an invite.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes):** upgrades/side-effects/shots/a-card-says-when-the-message-was-too-long/before-390.png shows the shortened text without a word about it, upgrades/side-effects/shots/a-card-says-when-the-message-was-too-long/after-390.png shows the sentence with the number of missing characters above the text; upgrades/side-effects/shots/a-newer-invite-stays-in-the-form/before-390.png shows the page without the form and without the second invite, upgrades/side-effects/shots/a-newer-invite-stays-in-the-form/after-390.png shows the second invite in the form and the sentence that it is not checked yet.

## Member: The session check reads many screens with one program start

Tier 1. The file belongs to the session lifecycle, so a second reader looks at it before it lands. Files: src/core/SessionManager.ts, tests/unit/session-manager-is-session-alive-async-tristate.test.ts, upgrades/next/all-screens-in-one-read.md (release note).

- **Harm removed.** Up to four program starts per session every five seconds: folder, completion check, screen, process number.
- **Smallest change.** One method that reads up to 20 sessions in one start, and an optional answer handed to the four places that asked for themselves.
- **Left out on purpose.** The deeper reads that happen only in rare cases (age limit, usage limit, a stuck paste). Every other caller of these helpers, which may need the screen of this very moment, for example after a key was pressed.

### Review

- **Over-block and under-block.** The completion check may close a session, so it must see the same text as before. A single read of 30 rows brings the pane and at most 30 rows above it. The shared read brings 80, and the same part is cut out with the pane height and the number of rows that exist. A test holds both sides of that border.
- **How old the answer is.** At most two seconds, the age the shared process table may already have. After that each session is read on its own.
- **No answer.** If one session has vanished, the terminal program stops at it and reports an error. Then every session of that group is read on its own for this pass, as today. Only sessions just shown alive are asked for, so this is rare.
- **An answer that is cut short.** Since version 3.8 a busy tmux may leave the end of a line it fills in empty and still report success. A session whose line lacks one of its numbers or its name does not count as answered and is read on its own; a missing folder is asked for on its own. The test holds this.
- **Text on a screen that looks like the separator.** The separator is a random value made for each read, so no screen can already show it.
- **Sessions with several panes.** The process number is used only when the window has one pane. Otherwise the single question is asked as before.
- **Size.** Groups of 20 sessions. The command stays far below the 16 KB the terminal program takes. The answer stays below the 1 MB a child process may give back: measured, the answer for a whole group of twice that size was 251 KB and the largest single session 14 KB; with every one of 130 rows filled to 200 columns, 20 sessions give 520 KB. A group that did pass the limit would be read singly, as today.
- **Fewer than two sessions, or the non-blocking setting off.** Nothing changes.
- **Layer and authority.** See docs/signal-vs-authority.md. No new authority. All rules that decide on a session are the existing ones, used unchanged.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: each machine reads its own terminal sessions.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the callers of the non-blocking reads in src/core/SessionManager.ts and reads over all panes in src/core and src/monitoring.
- **Found:** the check whether sessions are alive was joined into one question in the change before this one. The screen was already read once instead of twice for two readers in October.
- **Differs:** this joins the reads of different sessions, not only of different readers.

### Constitution check

One run on the full text, 112 standards, one finding.

- **Judgment Within Floors.** It asks why these limits: 80 rows, 40 sessions (now 20, see Size), two seconds. 80 is the most that any of the readers served here asks for, so no reader loses a row. 20 sessions with names of 50 letters make a command of about 5 KB. With names long enough to pass 16 KB the terminal program refuses the command, and every session of the group is read on its own, as today: the limit can cost time, never an answer. Two seconds is the age the process table used in the same decision may already have. None of the three decides anything about a session.

### Framework generality

The shared read asks the terminal program only, for claude-code, codex-cli and gemini-cli sessions alike; which program runs in a session makes no difference to it.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: "Make a card" says when the message was too long

- **Harm:** a card holds at most 4,000 characters of what is needed. "Make a card" on a longer message fills in the first 4,000 and says nothing about the rest. Seen on 25 December 2026 with a message of 4,018 characters: the last 18 were gone. The end of a message often holds the date or the actual wish, so somebody can save half a request and not know it.
- **Smallest change:** the form says how many characters are missing, before anything is saved. An emoji of one sign on the border is left out whole instead of cut in half.
- **Left out on purpose:** the limit of 4,000 characters, the title, "Done when", the PIN, the text that is sent for a message that fits, and the link from the card to its message.

### Summary of the change

makeCardDraft in make-card.js also counts what did not fit, and openMakeCard shows it. Tier 1, the lightest of the review levels: one form, undone by a revert.

### Decision-point inventory

None. The note informs; it decides nothing.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The title is still shortened to 80 characters with "…", which can be seen.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that fills in the form and cuts the text.

### Framework generality

No difference: the form is the same for a message of any framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The PIN step and the saving are the same. For a message that is too long the button "Make the card" moves off the first screen at both tested sizes; the sheet scrolls to it.

### 6. External surfaces

The form "Make a card" at a message in the dashboard. No route, request format or stored data changes. Who may make a card does not change: it still needs the PIN.

### 6b. Operator-surface quality

No control is moved or added. "Make the card" stays the primary action. No raw values or ids are added, and nothing destructive is offered. At 390 pixels nothing runs off the side. For a message that is too long the note makes the form higher, and the button is reached by scrolling.

### 6c. Delight the user

The form says what it left out before it matters.

1. Clear visual hierarchy: the note stands between the label and the text it speaks of.
2. One obvious next action: unchanged, "Make the card".
3. Calm spacing and type: the shared quiet look for notes.
4. No internal ids or raw formatting: plain words and one number.
5. Polish matched across surfaces: one form serves phone and computer.

The pictures show the page code of both versions with made-up text, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. The form was opened directly on the page. They do not show a live dashboard or a physical phone.

A message 19 characters too long: before, nothing is said; after, the note.

Phone

- Before: upgrades/side-effects/shots/a-card-says-when-the-message-was-too-long/before-390.png

![Before: Phone](shots/a-card-says-when-the-message-was-too-long/before-390.png)

- After: upgrades/side-effects/shots/a-card-says-when-the-message-was-too-long/after-390.png

![After: Phone](shots/a-card-says-when-the-message-was-too-long/after-390.png)

Computer

- Before: upgrades/side-effects/shots/a-card-says-when-the-message-was-too-long/before-1280.png

![Before: Computer](shots/a-card-says-when-the-message-was-too-long/before-1280.png)

- After: upgrades/side-effects/shots/a-card-says-when-the-message-was-too-long/after-1280.png

![After: Computer](shots/a-card-says-when-the-message-was-too-long/after-1280.png)

### 7. Multi-machine posture

No state. The note is worked out from the message when the form opens.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

Nobody saves half a message without knowing it. The shipped form of both versions in Chrome on 25 December 2026, made-up text. A message 19 characters too long: before, 19 characters missing and nothing said; after, the note names the 19. An emoji on the border: before, cut in half; after, left out whole. A message of exactly 4,000 characters: no note in either version. One card saved in each version against a stand-in for the server: the same 4,000 characters and the same link to the message.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/console-make-card.test.ts. The shipped form of both versions in Chrome on 25 December 2026, made-up text. A message 19 characters too long: before, 19 characters missing and nothing said; after, the note names the 19. An emoji on the border: before, cut in half; after, left out whole. A message of exactly 4,000 characters: no note in either version. One card saved in each version against a stand-in for the server: the same 4,000 characters and the same link to the message.

### Seen before

- **Searched:** the form, the button that opens it, the limit of the work board, the tests, open pull requests and waiting changes.
- **Found:** the text is cut in one place, when the form is filled in. The board has the same limit of its own.
- **Differs:** the note uses the shared look for notes. No new control, no second step.

### Constitution check

One completed run, 112 standards, two possible points, both answered here; the code stays.

- **Is the limit of 4,000 characters a limit without a reason?** The limit is not new and this change does not move it. It belongs to the server's Work Board, which holds a need to 4,000 characters; a longer one would be refused there. The page already cut the text to fit, but silently. This change says what was cut and keeps the link to the whole message. Whether the limit itself is right is a question for the board, not for this page.
- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page of both versions with a made-up message and a stand-in for the server. The page as installed was not part of that. A look at the open form, without saving a card, on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of c82ed2a5 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The form says the number of missing characters before anything is saved.
2. An emoji on the border is left out whole.
3. The text that is sent, the limit of 4,000 characters and the link to the message are as before; a message that fits shows nothing new.
4. For a message that is too long the button "Make the card" is no longer on the first screen. That is acceptable: the sheet scrolls, and "Done when" above it has to be filled in anyway.

**Pictures reviewed (Ladder Operations):** before-390.png, after-390.png, before-1280.png and after-1280.png. All four were opened by the reviewer.

Tier 1. Runtime file: dashboard/console/make-card.js. Test file: tests/unit/console-make-card.test.ts.

- **Harm removed.** A card holds at most 4,000 characters of what is needed. "Make a card" on a longer message fills in the first 4,000 and says nothing about the rest. Seen on 25 December 2026 with a message of 4,018 characters: the last 18 were gone. The end of a message often holds the date or the actual wish, so somebody can save half a request and not know it.
- **Smallest change.** The form says how many characters are missing, before anything is saved. An emoji of one sign on the border is left out whole instead of cut in half.
- **Left out on purpose.** The limit of 4,000 characters, the title, "Done when", the PIN, the text that is sent for a message that fits, and the link from the card to its message.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: the note does not show the missing text itself, only how much it is. An emoji that is made of several signs, such as a family or a flag, can still lose a part. A note that was true when the form opened stays there when the text is edited afterwards.
- **Failure.** If the message has no text, no button is offered, as before.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The note is worked out from the message when the form opens.
- **External surfaces.** The form "Make a card" at a message in the dashboard. No route, request format or stored data changes. Who may make a card does not change: it still needs the PIN.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the form, the button that opens it, the limit of the work board, the tests, open pull requests and waiting changes.
- **Found:** the text is cut in one place, when the form is filled in. The board has the same limit of its own.
- **Differs:** the note uses the shared look for notes. No new control, no second step.

### Constitution check

One completed run, 112 standards, two possible points, both answered here; the code stays.

- **Is the limit of 4,000 characters a limit without a reason?** The limit is not new and this change does not move it. It belongs to the server's Work Board, which holds a need to 4,000 characters; a longer one would be refused there. The page already cut the text to fit, but silently. This change says what was cut and keeps the link to the whole message. Whether the limit itself is right is a question for the board, not for this page.
- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page of both versions with a made-up message and a stand-in for the server. The page as installed was not part of that. A look at the open form, without saving a card, on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Framework generality

No difference: the form is the same for a message of any framework, claude-code, codex-cli or gemini-cli.

## Member: A newer invite stays in the form

- **Harm:** you paste an invite and tap "Check it". If you paste a second one while the first is being checked, a good answer empties the box, whatever is in it. 0.9 seconds later the form closes, or another form that was opened meanwhile. Found by a trial on 25 December 2026. Nobody has reported it.
- **Smallest change:** only the invite that was checked is cleared. A newer one stays with its form, and the form says that it is not checked yet. Another form is not closed.
- **Left out on purpose:** the request that is sent, what the server checks, approving, declining, the PIN, making an invite, and the words when an invite cannot be used.

### Summary of the change

In openConnect (agents.js) the answer to a check clears only the submitted text, and the delayed closing looks first whether the form still belongs to it. Tier 1, the lightest of the review levels: one form, undone by a revert.

### Decision-point inventory

None. The form keeps text; it decides nothing about an invite.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

Text in the other fields of the form is not looked at; they are not changed by a check.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that handles the answer to a check.

### Framework generality

No difference: the form is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

"+ Connect another agent", "Make a new invite" and the link from the agent open the same form and all gain the change.

### 6. External surfaces

The form "I was sent one" on the page Other agents in the dashboard. No route, request format or stored data changes. Pairing, trust, approval and the PIN do not change.

### 6b. Operator-surface quality

No control is moved or added. "Check it" works again as soon as a newer invite stands in the box. No raw values or ids are added, and nothing destructive is offered. At 390 pixels the line wraps and nothing runs off the side.

### 6c. Delight the user

The form keeps what you pasted.

1. Clear visual hierarchy: the line stands right under the button it speaks of.
2. One obvious next action: "Check it".
3. Calm spacing and type: the existing status line.
4. No internal ids or raw formatting: two plain sentences.
5. Polish matched across surfaces: one form serves phone and computer.

The pictures show the page of both versions with made-up text, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

A second invite pasted while the first is checked, 1.5 seconds after the answer: before, the form is closed and the text is gone; after, it stays.

Phone

- Before: upgrades/side-effects/shots/a-newer-invite-stays-in-the-form/before-390.png

![Before: Phone](shots/a-newer-invite-stays-in-the-form/before-390.png)

- After: upgrades/side-effects/shots/a-newer-invite-stays-in-the-form/after-390.png

![After: Phone](shots/a-newer-invite-stays-in-the-form/after-390.png)

Computer

- Before: upgrades/side-effects/shots/a-newer-invite-stays-in-the-form/before-1280.png

![Before: Computer](shots/a-newer-invite-stays-in-the-form/before-1280.png)

- After: upgrades/side-effects/shots/a-newer-invite-stays-in-the-form/after-1280.png

![After: Computer](shots/a-newer-invite-stays-in-the-form/after-1280.png)

### 7. Multi-machine posture

No state. Everything lives in the open form.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

What somebody pasted stays until it is checked. The shipped page of both versions in Chrome on 25 December 2026, made-up text, every request answered by a stand-in. A second invite pasted during the check, pasted in the 0.9 seconds after it, or typed into a form opened meanwhile: lost in all three cases before, kept in all three after. The normal check closes the form in both versions. The request and its body are the same in both versions.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added. With a newer invite in the box the closing timer is not started.

### Evidence pointers

tests/unit/console-invite-draft.test.ts. The shipped page of both versions in Chrome on 25 December 2026, made-up text, every request answered by a stand-in. A second invite pasted during the check, pasted in the 0.9 seconds after it, or typed into a form opened meanwhile: lost in all three cases before, kept in all three after. The normal check closes the form in both versions. The request and its body are the same in both versions.

### Seen before

- **Searched:** the form, everything that opens it, the shared code that opens and closes forms, the tests, open pull requests and waiting changes.
- **Found:** the box is emptied and the form closed in one place, after a good check.
- **Differs:** it uses the shared question whether a form is open. No new control, no shared helper.

### Constitution check

One completed run, 112 standards, one possible point, right and answered here; the code stays.

- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page of both versions with made-up invites and a stand-in for the server. The page as installed was not part of that. A look at the form, without a real invite, on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 46661d31 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. Only the invite that was checked is cleared. A newer one keeps its form and its button, and the form says at once that it is not checked yet.
2. Another open form is not closed. The form closed by hand still draws the page again.
3. The request and its body, approve, decline and PIN are unchanged.
4. While a newer invite or another form is open, the page behind is not drawn again. The first invite then shows at the top only after the next good check or a reload. That is acceptable.
5. A newer invite typed only during the 0.9 seconds after a good answer stands beside "Got it" until that time is over. That is acceptable.
6. Nobody has reported the fault. It was found by a trial.

**Pictures reviewed (Ladder Operations):** before-390.png, after-390.png, before-1280.png and after-1280.png. All four were opened by the reviewer.

Tier 1. Runtime file: dashboard/console/agents.js. Test file: tests/unit/console-invite-draft.test.ts.

- **Harm removed.** You paste an invite and tap "Check it". If you paste a second one while the first is being checked, a good answer empties the box, whatever is in it. 0.9 seconds later the form closes, or another form that was opened meanwhile. Found by a trial on 25 December 2026. Nobody has reported it.
- **Smallest change.** Only the invite that was checked is cleared. A newer one stays with its form, and the form says that it is not checked yet. Another form is not closed.
- **Left out on purpose.** The request that is sent, what the server checks, approving, declining, the PIN, making an invite, and the words when an invite cannot be used.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: while a newer invite or another form is open, the first invite shows at the top only after the next good check or a reload. An invite typed in the 0.9 seconds after a good answer stands beside "Got it" until that time is over.
- **Failure.** If the check fails, the text stays and the reason is shown, as before.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. Everything lives in the open form.
- **External surfaces.** The form "I was sent one" on the page Other agents in the dashboard. No route, request format or stored data changes. Pairing, trust, approval and the PIN do not change.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the form, everything that opens it, the shared code that opens and closes forms, the tests, open pull requests and waiting changes.
- **Found:** the box is emptied and the form closed in one place, after a good check.
- **Differs:** it uses the shared question whether a form is open. No new control, no shared helper.

### Constitution check

One completed run, 112 standards, one possible point, right and answered here; the code stays.

- **Is the change proven on the real surface?** Not yet, and the record does not claim it. Chrome ran the shipped page of both versions with made-up invites and a stand-in for the server. The page as installed was not part of that. A look at the form, without a real invite, on the installed dashboard stays owed and is on the list for after the installation. Until then the change counts as built and tested, not as done.

### Framework generality

No difference: the form is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.
