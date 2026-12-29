# Side-Effects Review — Group: a plain sign-in card, a button named Approve, and a start that survives a failed notice

**Version / slug:** `group-plain-card-and-safe-start`

**Change class:** correction — corrects: observed: on 28 December 2026 the sign-in card called two different accounts two copies and did not say what the person can decide, and an approval button was labelled Let it run anyway, and on 28 December 2026 a test run ended with an error although all its cases passed, twice on a free Mac of GitHub, because a notice at the start of the server failed and nobody caught it — surface: the sign-in card in Needs you, and the approval for the fix worker on the page Development and on the Feedback Drain tab, and the start of the server

1. **Harm, one per member:** (1) The sign-in card called two different accounts two copies and did not say what the person can decide. An approval button was labelled Let it run anyway, so a person who looked for an approve button did not find one. (2) Three notices at the start of the server were sent off with nobody catching a failure. Such a failure is fatal for the server unless its words are known as harmless. It was seen twice, both times in a test, and not on a running agent.
2. **Smallest change:** (1) The card counts accounts when every notice names one, and the one general sign-in notice gets a plain question and text. The button is named Approve, and the sentence beside it says what is approved. LIVE: on with the installation. (2) One small method sends these three notices and writes one line to the log when a notice cannot be written. LIVE: on with the installation.
3. **Left out:** (1) Notices with their own instruction keep their words. The Telegram message, the page Accounts and the rule that decides whether a card is shown are unchanged. (2) Other calls of the same form elsewhere stay as they are: the commonest cause, a list that cannot be written, is caught further inside, and no case of them has been seen.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The sign-in card asks a plain question, and an approval has a button named Approve | group-plain-card-and-safe-start.md | upgrades/side-effects/plain-card-and-safe-start.eli16.md |
| A notice at the start that cannot be written no longer ends the server | group-plain-card-and-safe-start.md | upgrades/side-effects/plain-card-and-safe-start.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one says in a card and beside a button what you can decide, and one keeps the server running when a notice at its start cannot be written, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the sign-in card a revert does. For the notice at the start a revert does.

## Side-effects questions

1. **Over-block:** A notice that names no account keeps the count of copies, also when two accounts stand behind it. None known: only a failure of these three notices is caught.
2. **Under-block:** The card can ask for a sign-in that Accounts does not offer at that moment; its text says so with an if. A notice that failed stands only in the log until the next start.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added; the approval asks for the same confirmation as before. None is added. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The confirmation steps of the approval are the same as before, and nothing is approved before them. The check of the identity of the agent raises its notice again within minutes.
6. **External surfaces:** The words of one card and of one approval in the dashboard; The log of the server can hold one more line.
7. **Multi-machine posture:** The card names the computers it speaks of, as before. Each computer writes to its own log.
8. **Rollback cost:** revert the commit, or one member's files. The old words come back; nothing is stored. A failed notice can end the server again; nothing is stored.

## Framework generality

The pages show the same words, whatever engine needs the sign-in; the question names Claude or Codex. The server starts in the same way for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The sign-in card and the approval, on 28 December 2026: exactly the six planned cases fail without the change, and all pass with it.
- The notice at the start, on 28 December 2026: exactly the one planned case fails without the change, and all pass with it.

## 6b. Operator-surface quality

The words of one card and of one approval. No page changes for this part.

## 6c. Delight the user

A card says in plain words what you can do, and a button says what it does.

The pictures come from a real browser with invented content.

The sign-in card, 1280 points wide:

- Before: upgrades/side-effects/shots/plain-sign-in-card/before-card-1280.png
- After: upgrades/side-effects/shots/plain-sign-in-card/after-card-1280.png

The same card, 390 points wide:

- Before: upgrades/side-effects/shots/plain-sign-in-card/before-card-390.png
- After: upgrades/side-effects/shots/plain-sign-in-card/after-card-390.png

The approval on the page Development, 1280 points wide:

- Before: upgrades/side-effects/shots/plain-sign-in-card/before-approve-1280.png
- After: upgrades/side-effects/shots/plain-sign-in-card/after-approve-1280.png

The same approval, 390 points wide:

- Before: upgrades/side-effects/shots/plain-sign-in-card/before-approve-390.png
- After: upgrades/side-effects/shots/plain-sign-in-card/after-approve-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats; no request is added. Nothing repeats; a failed notice is not tried again by this method.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The card and the approval existed; their words did not say what can be decided. The notices existed; a failure of them was not caught.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the sign-in card; one run for the notice at the start), every run completed; every point is answered in the member's record: One completed run for the sign-in card on 28 December 2026 with two points, both are answered in its record, One completed run for the notice at the start on 28 December 2026 with two points, both are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/plain-sign-in-card/before-card-1280.png, upgrades/side-effects/shots/plain-sign-in-card/after-card-1280.png, upgrades/side-effects/shots/plain-sign-in-card/before-card-390.png, upgrades/side-effects/shots/plain-sign-in-card/after-card-390.png, upgrades/side-effects/shots/plain-sign-in-card/before-approve-1280.png, upgrades/side-effects/shots/plain-sign-in-card/after-approve-1280.png, upgrades/side-effects/shots/plain-sign-in-card/before-approve-390.png, upgrades/side-effects/shots/plain-sign-in-card/after-approve-390.png. Before, the card is titled Claude Code sign-in repair and says 2 copies; now it asks Sign in to Claude? and says 2 accounts. Before, the approval button says Let it run anyway; now it says Approve, and the text above it says what is approved. Nothing is cut off at either width.

## Member: The sign-in card says what you can decide

- **Harm:** The sign-in card called two different accounts two copies and did not say what the person can decide. An approval button was labelled Let it run anyway, so a person looking for an approve button did not find one.
- **Smallest change:** Count accounts when every notice names one. Replace the title and text of the one general sign-in notice. Label the button Approve and say beside it what is approved.
- **Left out on purpose:** Notices with their own instruction keep their words. The Telegram message, the Accounts page and the rule that decides whether a sign-in card is shown are unchanged. The headline of the Feedback Drain tab keeps its button Review and decide.

### Summary of the change

`repairNotice` counts the accounts its notices name and writes a plain title and text for the general sign-in notice. Two places that offer the fix worker approval label it Approve and say beside it what is approved.

### Decision-point inventory

None by a model.

### 1. Over-block

Nothing is blocked. If one notice names no account, the card keeps the count of copies. Three notices for two accounts read as two accounts, so the repeated one is not mentioned.

### 2. Under-block

The card is still shown when Accounts offers no Sign in button for one of the accounts. That is why it says "If Accounts shows Sign in". Whether such a card should be shown at all is a different rule and is not changed here.

### 3. Level-of-abstraction fit

Simplest sound route: the words change in the function that already rewrites these notices, and at the two buttons.

### Framework generality

Claude and Codex notices use the same rule. Any other title keeps its words.

### 4. Signal and authority

Text only. The approval sends the same plan request, shows the same full wording and asks for the same confirmation. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. The code counts names and compares fixed words.

### 5. Interactions

If the stored title or sentence changes later, the card shows the stored words again. The order of the list, the link of the card and the rule for showing it are unchanged.

### 6. External surfaces

The sign-in card in Needs you, also where the phone app shows that list, and the fix worker approval in Development and on the Feedback Drain tab. No route, field or stored value changes.

### 6b. Operator-surface quality

The card opens with a question and the number of accounts. The approval has one button with the thing approved beside it, and the full wording before the confirmation. Looked at in pictures with invented data at 1280x728 and 390x844.

### 6c. Delight the user

1. Clear visual hierarchy. The card opens with a question, and the number of accounts stands under it. The approval opens with what is needed.
2. One obvious next action. The approval has one button named Approve. The sign-in card keeps its one link to the details.
3. Calm spacing and type. Sizes, colours and spacing are unchanged. The sentence beside the approval is longer than before, because it says what is approved.
4. No internal ids or raw formatting. The new words contain none.
5. Polish matched across surfaces. Both approval places use the same label and the same sentence. The phone app shows the same Needs you list.

The pictures come from a real browser with invented content, dark theme. Placeholders such as an unknown version in the Feedback Drain pictures come from the incomplete invented data, before and after alike.

The sign-in card.

Phone, 390 wide:

- Before: upgrades/side-effects/shots/plain-sign-in-card/before-card-390.png
- After: upgrades/side-effects/shots/plain-sign-in-card/after-card-390.png

Computer, 1280 wide:

- Before: upgrades/side-effects/shots/plain-sign-in-card/before-card-1280.png
- After: upgrades/side-effects/shots/plain-sign-in-card/after-card-1280.png

The approval in Development.

Phone, 390 wide:

- Before: upgrades/side-effects/shots/plain-sign-in-card/before-approve-390.png
- After: upgrades/side-effects/shots/plain-sign-in-card/after-approve-390.png

Computer, 1280 wide:

- Before: upgrades/side-effects/shots/plain-sign-in-card/before-approve-1280.png
- After: upgrades/side-effects/shots/plain-sign-in-card/after-approve-1280.png

The approval on the Feedback Drain tab.

Phone, 390 wide:

- Before: upgrades/side-effects/shots/plain-sign-in-card/before-old-390.png
- After: upgrades/side-effects/shots/plain-sign-in-card/after-old-390.png

Computer, 1280 wide:

- Before: upgrades/side-effects/shots/plain-sign-in-card/before-old-1280.png
- After: upgrades/side-effects/shots/plain-sign-in-card/after-old-1280.png

### 7. Multi-machine posture

The page that lists the notices writes the words from the notices it receives. A server without this change shows the old words until it is updated.

### 8. Rollback cost

Revert the commit. No data changes. LIVE: on with the installation. Then read the Needs you list with a waiting sign-in and compare the count with the accounts its notices name.

### Conclusion

Two accounts read as two accounts, and an approval is called an approval. The model cases cover one account, two accounts, a repeated notice for one account, a notice that names no account and a notice with its own instruction. A route case covers a computer that can be read and one that cannot. The approval cases check the label, the sentence beside it and that the same request is sent.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/console-home-model.test.ts, tests/unit/console-development.test.ts, tests/unit/feedback-triage-ui.test.ts, tests/integration/needs-owner-admission-replay-fidelity.test.ts. The model cases cover one account, two accounts, a repeated notice for one account, a notice that names no account and a notice with its own instruction. A route case covers a computer that can be read and one that cannot. The approval cases check the label, the sentence beside it and that the same request is sent.

### Seen before

- **Searched:** our records, the changes and the code for the sign-in notice, the list builder and both places with the approval button.
- **Found:** 2026-10-19, docs/DASHBOARD-UX-EVIDENCE.md records that the label Let it run anyway could not be recognised as an approval; it was still in use. 2026-12-27, a change (#5506) made the sign-in notice open its account; the list builder still counted notices under one title without comparing the accounts.
- **Differs:** this change names the number of accounts and renames the button. It reuses the account named in each notice and the existing notice rewriter. No second rule.

### Constitution check

One run on 2026-12-28 on the final text and the code change, two points. The code stays as it is, for these reasons.

- **A card may ask for a sign-in that Accounts does not offer.** True, and named under Under-block. The card says "If Accounts shows Sign in" and says that the account can be left signed out, so it promises no button. The old card told the person to tap Sign in without that condition. Whether such a card should be shown at all belongs to the rule for showing it, which this change does not touch.
- **The look at the real list comes after the installation.** True. Before it there are cases on the page models, a route case and pictures with invented data. This change alters words only. The look at the real Needs you list is owed after the installation, and the change is not called proven before it.

### Second-pass review

**Reviewer:** Ladder Operations

**Concur: PASS.** The code was read by a non-author on 28 December 2026: the change and its cases on this base, seven files, byte for byte as passed before.

**Pictures reviewed by a separate reader who did not write the change, each one opened on 28 December 2026:** before-card-390.png, after-card-390.png, before-card-1280.png, after-card-1280.png, before-approve-390.png, after-approve-390.png, before-approve-1280.png, after-approve-1280.png, before-old-390.png, after-old-390.png, before-old-1280.png, after-old-1280.png. Concur: PASS.

- The pictures show the new title, the number of accounts, the label Approve and the sentence beside it. Nothing is cut off at either width.
- Weak points that do not block: the sentence beside the approval is long and stands twice on the Development page, and on the Feedback Drain tab it repeats part of the text above it. The message after the confirmation keeps its older words.
- Not in the pictures: the longer sign-in text, the case of two messages for one account, and the full wording before the confirmation.

Tier 1. Runtime files: dashboard/console/needs-model.js, dashboard/console/development-model.js, dashboard/feedback-triage.js. Test files: tests/unit/console-home-model.test.ts, tests/unit/console-development.test.ts, tests/unit/feedback-triage-ui.test.ts, tests/integration/needs-owner-admission-replay-fidelity.test.ts.

- **Harm removed.** The sign-in card called two different accounts two copies and did not say what the person can decide. An approval button was labelled Let it run anyway, so a person looking for an approve button did not find one.
- **Smallest change.** Count accounts when every notice names one. Replace the title and text of the one general sign-in notice. Label the button Approve and say beside it what is approved.
- **Left out on purpose.** Notices with their own instruction keep their words. The Telegram message, the Accounts page and the rule that decides whether a sign-in card is shown are unchanged. The headline of the Feedback Drain tab keeps its button Review and decide.
- **Over-block.** Nothing is blocked. If one notice names no account, the card keeps the count of copies. Three notices for two accounts read as two accounts, so the repeated one is not mentioned.
- **Under-block.** The card is still shown when Accounts offers no Sign in button for one of the accounts. That is why it says "If Accounts shows Sign in". Whether such a card should be shown at all is a different rule and is not changed here.
- **Failure.** If the stored title or sentence changes later, the card shows the stored words again.
- **Does the server wait?** No. There is no new request or timer.
- **Layer and authority.** Text only. The approval sends the same plan request, shows the same full wording and asks for the same confirmation. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page that lists the notices writes the words from the notices it receives. A server without this change shows the old words until it is updated.
- **External surfaces.** The sign-in card in Needs you, also where the phone app shows that list, and the fix worker approval in Development and on the Feedback Drain tab. No route, field or stored value changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** our records, the changes and the code for the sign-in notice, the list builder and both places with the approval button.
- **Found:** 2026-10-19, docs/DASHBOARD-UX-EVIDENCE.md records that the label Let it run anyway could not be recognised as an approval; it was still in use. 2026-12-27, a change (#5506) made the sign-in notice open its account; the list builder still counted notices under one title without comparing the accounts.
- **Differs:** this change names the number of accounts and renames the button. It reuses the account named in each notice and the existing notice rewriter. No second rule.

### Constitution check

One run on 2026-12-28 on the final text and the code change, two points. The code stays as it is, for these reasons.

- **A card may ask for a sign-in that Accounts does not offer.** True, and named under Under-block. The card says "If Accounts shows Sign in" and says that the account can be left signed out, so it promises no button. The old card told the person to tap Sign in without that condition. Whether such a card should be shown at all belongs to the rule for showing it, which this change does not touch.
- **The look at the real list comes after the installation.** True. Before it there are cases on the page models, a route case and pictures with invented data. This change alters words only. The look at the real Needs you list is owed after the installation, and the change is not called proven before it.

### Framework generality

Claude and Codex notices use the same rule. Any other title keeps its words.

## Member: A failed notice at the start does not end the server

### Three questions

1. **Harm removed, and how often:** three notices at the start of the server were sent off with nobody catching a failure. Such a failure is fatal for the server unless its words are known as harmless. Seen twice, both in a test on a computer that allows few processes; not seen on a running agent.
2. **Smallest change:** one small method sends these three notices and logs one line when a notice cannot be written.
3. **Left out on purpose:** other calls of the same form elsewhere stay as they are: the commonest cause, a list that cannot be written, is caught further inside, and no case of them has been seen.

### What is known and what is inferred

- Known: the method that writes a notice is asynchronous, so a failure inside it always comes later and is caught; a writer of another form would need its own look.
- Known: a notice that could not be written is not tried again by this method, and the person does not get it; only the line in the log shows it. That is no worse than before. The check of the agent's identity runs again every few minutes and raises its notice then; the other two are raised at the next start.
- Known: the line in the log holds the kind of the notice and the error, not its text.

### What changes

- `src/server/AgentServer.ts`: `raiseNotice`, used by the three notices at the start (a broken store of reports, too few processes allowed, two identities of one agent).
- `tests/e2e/work-board-alive.test.ts`: one more case, in the file whose run failed.

### 1. Over-block

Nothing is refused or held back.

### 2. Under-block

A notice that fails is only in the log. That was so before, if the server survived it.

### 3. Level-of-abstraction fit

At the three places that send a notice and go on without waiting for it.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None. Whether the write failed decides.

### 5. Interactions

The try around the notice about processes stays; it holds failures that come at once, the new method holds those that come later.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set. An entry asks for nothing and is recorded without a message.

### 6c. Delight the user

The comment beside the check promised that a failure there never takes the start down. Now that is true.

### Self-action
no new action.

### Simplest robust route
simplestRobustRoute: Required outcome: a server that starts keeps running when a notice about it cannot be written. Failure prevented: an end of the whole server because of a message. Guard: the case makes such a notice fail and asks the running server for the work board.

### 7. Multi-machine posture
machine-local BY DESIGN: machine-local. Reason: each server sends the notices about its own start; nothing is stored or shared by this change.

### Team posture
Who may see: unchanged, by conversation. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every place in the server that sends a notice without waiting for it
- **Found:** many of them catch a failure with a line of their own; these three did not
- **Differs:** nothing is replaced; the three places get what the others have

### Constitution check

One run on 28 December 2026 checked this text against every rule and had two remarks. First, a notice that failed stays in the log only until the next start: that is named under Known; the check of the agent's identity raises its notice again within minutes. Second, a failure that comes at once could slip past the new method: the method that writes a notice is asynchronous, so each of its failures arrives later and is caught.

### Second-pass review

**Reviewer:** Ladder Operations (non-author) read the whole difference on 28 December 2026 before the seal: the same three calls with the same content, only the outcome is caught; the line in the log carries the kind and the error, no text of the notice. No part of it can go. CODE PASS. One sentence was added to the paper on request: a notice that could not be written is not tried again.
