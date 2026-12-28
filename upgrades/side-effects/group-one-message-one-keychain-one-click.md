# Side-Effects Review — Group: one message for a pairing, one keychain for a check, and a closed popup is no failure

**Version / slug:** `group-one-message-one-keychain-one-click`

**Change class:** correction — corrects: observed: one pairing sent three messages within one minute, a Mac password prompt blocked unattended work for over three hours, and a sign-in step was reported as failed because its popup had closed itself — surface: pairing messages, routine Claude login checks and assisted sign-in

1. **Harm, one per member:** (1) One pairing put three messages into a conversation within one minute. Each said only how far the pairing had come, and the result was hard to find among them. (2) A password prompt blocked unattended work on one Mac for over three hours. Which program asked is not known. Routine Claude checks could search other, locked keychains. (3) A sign-in step that was done was reported as failed when its window closed itself on the click. Seen once, in a test run; that a real sign-in was hit is not shown.
2. **Smallest change:** (1) The steps of one invite change the message of the step before them, with an edit function that existed already. LIVE: on with the installation. (2) Both existing look-ups and the check of the installer name the login keychain. LIVE: on with the installation. (3) After a click without an answer the program looks once whether the popup is gone and the main page is still there. Only then does the click count. LIVE: on with the installation.
3. **Left out:** (1) Every text, the questions with buttons, who may answer them, the check codes, the deadlines and the pairing itself. (2) The list of keychains, the keys of the vault, the signing, and every write of a sign-in. (3) A second click, a longer time limit, and a window that closes before the button is released.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The steps of a pairing are now one message that is brought up to date, and the result is a message of its own | group-one-message-one-keychain-one-click.md | upgrades/side-effects/one-message-one-keychain-one-click.eli16.md |
| Routine Claude checks on a Mac now look only in the login keychain | group-one-message-one-keychain-one-click.md | upgrades/side-effects/one-message-one-keychain-one-click.eli16.md |
| A sign-in step that closes its own popup is no longer reported as failed | group-one-message-one-keychain-one-click.md | upgrades/side-effects/one-message-one-keychain-one-click.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps the steps of a pairing in one message, one reads the Claude sign-in only from the login keychain, and one counts a click whose window closed itself, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the pairing steps a revert does. For the sign-in checks a revert does. For the popup a revert does.

## Side-effects questions

1. **Over-block:** A step that a newly forwarded invite has overtaken is left out, because the new question replaces it. A sign-in that is kept only in another keychain may no longer appear in the usage checks. A popup that died at that very moment counts as clicked; the next step reads the page anew.
2. **Under-block:** After a restart a pairing can have two step messages instead of one. Other programs can still open a password prompt. If the list of windows is late, the step ends as an error, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Who may pair and who may answer stays as it is. No permission and no access list of a keychain changes. No sign-in is granted by this; the page itself decides. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A question for the person, the result, a refusal and a timeout still come as new messages. A renewal still writes to the default keychain. The next step alone says whether the sign-in went through.
6. **External surfaces:** Fewer messages in the conversation in which an invite was forwarded; The installer can leave out an account that is kept only in another keychain; The result of one step of an assisted sign-in.
7. **Multi-machine posture:** The machine that runs the pairing changes only a message that it sent itself. Each Mac reads its own login keychain. The sign-in runs on the machine with the browser.
8. **Rollback cost:** revert the commit, or one member's files. Each step is a new message again; nothing stored has to be undone. The checks search all keychains again. The step is reported as failed again when its window closes first.

## Framework generality

The pairing messages come from the server and are the same for every engine. The sign-in checks concern Claude accounts on a Mac; the other engines keep their own way. The assisted sign-in is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The pairing steps, on 28 December 2026: one pairing from the tap to the result, an edit that fails, a message that is gone, another chat and another machine. Eight cases fail without the change.
- The sign-in checks, on 28 December 2026: a simulated keychain command with a found, a missing and a refused entry, and a first installation that stays quiet. All cases pass.
- The popup, on 28 December 2026: nine new cases with a stand-in browser, of which seven fail without the change, on Linux and on a Mac. An existing case with a real browser ran too; one green run of it proves nothing by itself.

## 6b. Operator-surface quality

No page changes for the pairing steps; there are fewer Telegram messages. No page changes for the sign-in checks. No page changes for the popup.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No repeat is added. A step waits for the step before it of the same invite. No extra call is added; the time limits stay. The look at the windows happens once; no second click is made.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The edit function existed, but no pairing step used it. The look-ups existed, but they did not name a keychain. The click existed; a missing answer always counted as a failure.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the pairing steps; one run for the sign-in checks; one run for the popup), every run completed; every point is answered in the member's record: One completed run for the pairing steps, three points, all answered in the record of the change, One completed run for the sign-in checks, two points, both answered in the record of the change, One completed run for the popup, four points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The steps of a pairing are one message that is brought up to date

- **Harm:** on 28 December 2026 (UTC) one pairing put three messages into a conversation within one minute. Each said only how far the pairing had come, and the next one made it out of date. The reader is notified each time, and the message that matters, the result, is hard to find among them.
- **Smallest change:** the steps of one invite edit the message of the step before them, with an edit function that exists already. Sending now returns which message was written and in which chat. No setting, no stored field and no text is new.
- **Left out on purpose:** every text, the questions with buttons and who may answer them, check codes, deadlines, the result, refusals and timeouts, and pairing itself. The line "I am finishing by myself" stays a message of its own, because it carries the way to unpair.

### Summary of the change

postStep in PairingInviteTelegram.ts edits the step message of an invite or sends a new one. inOrder keeps the notices of one invite in their order. editTopicLinkMessage takes the chat, and chatOfTopic names the chat of a conversation.

### Decision-point inventory

One, by fixed rules: is this notice a step in between, and does the last step message still belong to the same invite, conversation and chat. No text is interpreted.

### 1. Over-block

When the invite is forwarded again while an edit is failing, that one old step is left out. All others are sent, as an edit or as a new message.

### 2. Under-block

Which message belongs to a pairing is kept in memory only. After a restart, or when no message number came back, the next step is a new message.

### 3. Level-of-abstraction fit

Simplest sound route: where the notices are turned into messages. The pairing itself does not know about chats, and the way out does not know what belongs to one pairing.

### Framework generality

The messages are written by the server, not by a session. They are the same for agents on claude-code, codex-cli, gemini-cli and any other framework.

### 4. Signal and authority

None is added. The change decides nothing about who may pair. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A message about a failed tap goes through the same order and ends the step message, so a new try starts below it. The two other users of the edit function name no chat and keep the main one.

### 6. External surfaces

The messages an agent writes into a conversation during a pairing. No setting, route or page is new, and no text of a message changes.

### 7. Multi-machine posture

The machine that runs the pairing writes and edits its own message. Nothing is stored for or asked of another machine.

### 8. Rollback cost

Revert the commit. Each step is a new message again; nothing stored has to be undone.

### Conclusion

A pairing shows one message that stays current and one result, and a step whose message cannot be changed is sent as a new one. Only a step that a newly forwarded invite has overtaken is left out. Up to four messages of a pairing become one message and up to three edits. No model is asked and nothing is written to disk.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A pairing has at most one step message at a time. It ends with the result, a refusal, a timeout, an expiry or a new forward; each notice leads to one edit or one message, never to a repeat.

### Evidence pointers

tests/unit/threadline/PairingInviteTelegram-notices.test.ts, tests/unit/telegram-pins.test.ts, tests/e2e/threadline/pairing-handshake-production-path.test.ts. Up to four messages of a pairing become one message and up to three edits. No model is asked and nothing is written to disk.

### Seen before

- **Searched:** who calls the sending of a pairing notice, every notice and its text, the functions that edit a message, and how a conversation finds its chat.
- **Found:** all notices go through one function, and an edit function with the right rules for a message that is gone exists. It always named the main chat, although message numbers count per chat; it now takes the chat as well.
- **Not a repeat:** on main each step is a new message.
- **Honest limit:** which message belongs to a pairing is kept in memory. After a restart the next step is a new message.

### Constitution check

One completed run on 28 December 2026 at 03:16 Pacific, 113 standards, three possible points, all answered. One was right about this record, and its sentences are corrected; the code did not change.

- **A step can still be a message of its own (Near-Silent Notifications)?** Yes, one instead of up to four. The steps follow the tap of a person on Approve and answer the question whether something is happening; the first one is a message, the others change it. After a restart or a failed edit a second one can appear, because the alternative is that the person hears nothing until the result.
- **Who may see the progress of a pairing (An Instar Agent Always Serves a Team)?** The same people as before. The steps go into the conversation in which the invite was forwarded, where the question and the result stand too. No text, reader or conversation is new, and who may approve is not touched. When an invite moves to another conversation, no step follows it there.
- **The record promised that no step is lost, and named a case where one is (Claims Carry Their Evidence and Its Limits)?** Right. The conclusion and the overview now say it as it is: a step whose message cannot be changed is sent as a new one, and only a step that a newly forwarded invite has overtaken is left out, on purpose.

### Second-pass review

**Reviewer:** Identity and Security, a session that did not write the change, named the limits before the code and read it in full on 28 December 2026.

**Verdict:** PASS on the code

1. The first reading found two gaps. A message number counts per chat, so an edit must name the chat the message was sent to. And a step whose edit fails must not appear in a conversation the invite has moved to meanwhile. Both were repaired.
2. The second reading found two more. When another machine sent the message, its chat is not known here, so nothing is edited. And a step or a failed tap that waits for its turn keeps the question it belongs to, and is dropped when the invite was forwarded anew. Both were repaired, each with a case of its own.
3. Checked and found good: questions with buttons are never edited, a button of an older question approves nothing, and the message with the way to unpair stays a message of its own.
4. After that reading the test run showed two older cases that a notice went out a moment later than before, also when nothing was waiting. Now only a notice behind a running step waits. The same session read this difference and the one line that was merged with a newer change on main, and its verdict stands.

Tier 1. Runtime file: src/threadline/PairingInviteTelegram.ts, src/messaging/TelegramAdapter.ts, src/server/routes.ts. Test file: tests/unit/threadline/PairingInviteTelegram-notices.test.ts, tests/unit/telegram-pins.test.ts, tests/e2e/threadline/pairing-handshake-production-path.test.ts.

- **Harm removed.** On 28 December 2026 (UTC) one pairing put three messages into a conversation within one minute. Each said only how far the pairing had come, and the next one made it out of date. The reader is notified each time, and the message that matters, the result, is hard to find among them.
- **Smallest change.** The steps of one invite edit the message of the step before them, with an edit function that exists already. Sending now returns which message was written and in which chat. No setting, no stored field and no text is new.
- **Left out on purpose.** Every text, the questions with buttons and who may answer them, check codes, deadlines, the result, refusals and timeouts, and pairing itself. The line "I am finishing by myself" stays a message of its own, because it carries the way to unpair.
- **Over-block and under-block.** Over-block: a step that is overtaken by a newly forwarded invite is not sent, because the new question replaces it. Under-block: after a restart a pairing can have two step messages instead of one.
- **Failure.** A failed edit, a message that is gone, an unknown chat or a message sent by another machine lead to a new message, as today. A new message that cannot be sent is reported as before.
- **Does the server wait?** A step waits for the step before it of the same invite, so they cannot overtake each other. Other pairings do not wait, and no answer to a tap waits, except the message about a failed one.
- **Layer and authority.** None is added. The change decides nothing about who may pair. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that runs the pairing writes and edits its own message. Nothing is stored for or asked of another machine.
- **External surfaces.** The messages an agent writes into a conversation during a pairing. No setting, route or page is new, and no text of a message changes.
- **Rollback.** Revert the commit. Each step is a new message again; nothing stored has to be undone.
- LIVE: on with the installation.

### Seen before

- **Searched:** who calls the sending of a pairing notice, every notice and its text, the functions that edit a message, and how a conversation finds its chat.
- **Found:** all notices go through one function, and an edit function with the right rules for a message that is gone exists. It always named the main chat, although message numbers count per chat; it now takes the chat as well.
- **Not a repeat:** on main each step is a new message.
- **Honest limit:** which message belongs to a pairing is kept in memory. After a restart the next step is a new message.

### Constitution check

One completed run on 28 December 2026 at 03:16 Pacific, 113 standards, three possible points, all answered. One was right about this record, and its sentences are corrected; the code did not change.

- **A step can still be a message of its own (Near-Silent Notifications)?** Yes, one instead of up to four. The steps follow the tap of a person on Approve and answer the question whether something is happening; the first one is a message, the others change it. After a restart or a failed edit a second one can appear, because the alternative is that the person hears nothing until the result.
- **Who may see the progress of a pairing (An Instar Agent Always Serves a Team)?** The same people as before. The steps go into the conversation in which the invite was forwarded, where the question and the result stand too. No text, reader or conversation is new, and who may approve is not touched. When an invite moves to another conversation, no step follows it there.
- **The record promised that no step is lost, and named a case where one is (Claims Carry Their Evidence and Its Limits)?** Right. The conclusion and the overview now say it as it is: a step whose message cannot be changed is sent as a new one, and only a step that a newly forwarded invite has overtaken is left out, on purpose.

### Framework generality

The messages are written by the server, not by a session. They are the same for agents on claude-code, codex-cli, gemini-cli and any other framework.

## Member: Routine Claude checks use the login keychain on Mac

- **Harm:** A password prompt blocked unattended work on one Mac for over three hours. The logs did not identify the caller. Routine Claude checks could search unrelated locked keychains.
- **Smallest change:** Pass the login keychain to both existing lookup attempts and the installer presence check.
- **Left out on purpose:** The keychain search list, vault keys, signing, credential writes and swap operations stay as they were.

### Summary of the change

Scope routine reads to login. Preserve the existing search for a credential merge and for swap operations.

### Decision-point inventory

The type of operation determines which keychain to search. No interpretation of a message or permission is involved.

### 1. Over-block

An entry kept only in another keychain is invisible to these checks.

### 2. Under-block

Other lookups can still prompt. Renewal writes to the default keychain. If it differs from login the read and write may use different keychains.

### 3. Level-of-abstraction fit

Simplest sound route: Choose the keychain where the existing command arguments are built.

### Framework generality

Only Claude login reads on macOS use this path. Other engines and file stores are unchanged.

### 4. Signal and authority

The change grants no permission and changes no access list. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The usage poller treats a missing item as unavailable. A refresh with no readable item stops before an exchange. A recorded login remains uncertain on a failed installer proof.

### 6. External surfaces

The installer can omit an account held only in a different keychain. No new route or button.

### 7. Multi-machine posture

Each Mac reads its own login keychain. We checked that login is the default and first on our Macs. No settings are copied.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The change removes a possible source of prompts. The original cause remains unknown. To be looked at after the installation: count password dialogs that stay open longer than ten minutes over the next two days. The aim is zero.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new retry, loop or scheduled work.

### Evidence pointers

tests/unit/claude-keychain-account-read.test.ts, tests/unit/credential-provider-async-read.test.ts. To be looked at after the installation: count password dialogs that stay open longer than ten minutes over the next two days. The aim is zero.

### Seen before

- **Searched:** Claude credential reads, the installer, the usage poller and reads that precede a write.
- **Found:** two lookup forms and the installer probe could search all keychains. A merge read must still see the same entries as its writer.
- **Not a repeat:** the existing account selector chooses an item within a service. This change limits the keychain searched.
- **Honest limit:** the process that caused the observed dialog is unknown.

### Constitution check

The review on 28 December 2026 checked 113 standards and raised two concerns.

- **Choice of keychain (Rule 57).** A routine check has a specific purpose and location. An unlocked keychain can still contain an unrelated entry for the same service. The lookup has no evidence that such an entry is the intended login. Both attempts therefore stay in the login keychain. This excludes accounts kept only elsewhere.
- **Read and write locations (Rule 33).** Automatic renewal writes to the default keychain. We checked that login comes first and is the default on our Macs. This is a configuration observation, not an invariant. A different default can receive a renewal that later reads miss. The release note names this limitation. Changing where credentials are written requires a separate decision. The existing swap and merge paths retain their previous search scope.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the builder.

**Verdict:** PASS on the code on 28 December 2026.

The first review caught a warning during ordinary first-time setup. The revised discovery check quietly returns false when no entry exists. The server retains a single warning. The reviewer also checked that a missing routine entry cannot create a key and that swap and merge reads keep their previous scope.

Tier 1. Runtime file: src/core/OAuthRefresher.ts, src/core/CredentialSwapExecutor.ts, src/monitoring/CredentialProvider.ts, src/install/accounts.ts. Test file: tests/unit/claude-keychain-account-read.test.ts, tests/unit/credential-provider-async-read.test.ts.

- **Harm removed.** A password prompt blocked unattended work on one Mac for over three hours. The logs did not identify the caller. Routine Claude checks could search unrelated locked keychains.
- **Smallest change.** Pass the login keychain to both existing lookup attempts and the installer presence check.
- **Left out on purpose.** The keychain search list, vault keys, signing, credential writes and swap operations stay as they were.
- **Over-block and under-block.** Only entries in login are visible to routine reads. Other programs and the swap path can still open a prompt.
- **Failure.** Both lookup attempts stay in login. An absent result yields no usage reading. The credential reader warns once per process without account details. Discovery stays quiet.
- **Does the server wait?** No extra calls or waits. The existing time limits apply.
- **Layer and authority.** The change grants no permission and changes no access list. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each Mac reads its own login keychain. We checked that login is the default and first on our Macs. No settings are copied.
- **External surfaces.** The installer can omit an account held only in a different keychain. No new route or button.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: On with the next installation. No setting changes.

### Seen before

- **Searched:** Claude credential reads, the installer, the usage poller and reads that precede a write.
- **Found:** two lookup forms and the installer probe could search all keychains. A merge read must still see the same entries as its writer.
- **Not a repeat:** the existing account selector chooses an item within a service. This change limits the keychain searched.
- **Honest limit:** the process that caused the observed dialog is unknown.

### Constitution check

The review on 28 December 2026 checked 113 standards and raised two concerns.

- **Choice of keychain (Rule 57).** A routine check has a specific purpose and location. An unlocked keychain can still contain an unrelated entry for the same service. The lookup has no evidence that such an entry is the intended login. Both attempts therefore stay in the login keychain. This excludes accounts kept only elsewhere.
- **Read and write locations (Rule 33).** Automatic renewal writes to the default keychain. We checked that login comes first and is the default on our Macs. This is a configuration observation, not an invariant. A different default can receive a renewal that later reads miss. The release note names this limitation. Changing where credentials are written requires a separate decision. The existing swap and merge paths retain their previous search scope.

### Framework generality

Only Claude login reads on macOS use this path. Other engines and file stores are unchanged.

## Member: A click that closes its own sign-in window counts as made

### Three questions

1. **Harm removed, and how often:** a sign-in step that was done is no longer reported as failed when its window closes itself on the click. Seen once, in a test run on Linux in December 2026; that a real sign-in was hit is not shown.
2. **Smallest change:** after a release that got no answer, the program looks once whether the popup is gone and the main page is still there. Only then does the click count. A longer time limit would not have helped: the answer never comes.
3. **Left out on purpose:** a second click, a longer limit, and a window that closes before the button is released. The first could press twice, the second waits for nothing, the third is a click that was not made.

### What is known and what is inferred

- Known: over the pipe a popup that closed itself may be noticed only when the time limit of the click ends, as before.
- Known: a click on a button that Chrome answers with an error although the page moves on is now an error of that step. It used to be covered by submitting the form.

### What changes

- `src/core/ChromeCdpReloginBrowser.ts`: a release without an answer counts as a click when the popup is gone and the main page is still there. A form is submitted without its button only when there is no button; until now any error led there, and over the pipe it could reach the form of the main page.
- `tests/unit/chrome-cdp-click-closes-popup.test.ts`: nine cases. A small local server plays the browser, because the real one closes that fast only now and then.

### 1. Over-block

A step can now fail where it was covered up before: when Chrome answers the click on a button with an error. The sign-in then reports it and its next try starts from the page as it is.

### 2. Under-block

A main window that closes itself on a click. That ends the browser of the sign-in and stays an error.

### 3. Level-of-abstraction fit

In the one function through which every real click of an assisted sign-in goes.

### 4. Signal vs authority compliance

No permission is touched. Which account may be chosen and where a passkey may be used is decided before the click, as until now.

### 4b. Judgment-point check

Whether a window is still in the list of the browser is a plain fact. No case has to be weighed.

### 5. Interactions

Before every step the program connects to the newest window, or to the main page when the popup is gone. That is unchanged, and it is that step which says whether the sign-in went on.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

A sign-in that went through is not started over.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a click that was made is not reported as failed, and nothing is submitted twice. Counting every ended connection as a click is out, because a browser that died would pass for a finished step. Failure prevented: a repeated sign-in after a good one, and a second submission. Guard: four cases for what counts, five for what does not.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine drives its own browser. Reason: machine-local, hardware-bound-resource.

### Team posture
Who may see: nothing new is shown to anybody. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every caller of the click, both ways the program talks to the browser, and what each step does after a click
- **Found:** one function for all clicks; a form step that took any error for a missing button
- **Differs:** the connection to a new window was already made anew before every step and stays as it is.

### Constitution check

one run on the draft of this text on 28 December 2026, report conformance-popclose-0739: 113 standards read, four remarks, none hidden here.
- A popup that is gone does not prove the click: right, it could have died at that very moment. Nothing more is claimed than that the step may go on. The next step reads the page anew, and only that says whether the sign-in went through.
- Every error of the release is looked at, not only a missing answer: on purpose. When the popup is gone, an error and a silence mean the same, that nobody was left to answer. If the popup is still there, the error goes on unchanged.
- One look instead of several: if the list were ever late, the step ends as an error, as it always did. That is the safe side; a second look is worth building when that is seen.
- Tests with a stand-in browser: right. The real browser closes that fast only now and then, so the stand-in makes it certain. The existing case with a real browser and a popup runs too, but one green run of it does not prove the repair. If it fails with the same words again, the cause is open again.

### Second-pass review

**Reviewer:** Identity (non-author), read on 28 December 2026, verdict PASS on the code: a click counts only when the popup is gone and the main page is still there, a failure before the release goes on as an error, and only a missing button lets the form be submitted without one. The nine cases were read, not run, by the reader.
