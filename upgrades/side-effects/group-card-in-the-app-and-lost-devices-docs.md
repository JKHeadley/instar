# Side-Effects Review — Group: a card opens in the app, and lost devices in the docs

**Version / slug:** `group-card-in-the-app-and-lost-devices-docs`

**Change class:** correction — corrects: observed: on 27 December 2026 the page was read and asks for a notice also when it is already open inside the app on that phone, so the person waits for a notice to the device in their hand; since 27 December 2026 the docs check of the main branch fails on GitHub because a new command stands in no page — surface: the step "Approve on your phone" of a card on the Work page, inside the app and public documentation

1. **Harm, one per member:** (1) Whoever opens the Work page inside the app and taps "Approve on your phone" is told to wait for a notice on the very phone they are holding. If the notice comes late or not at all, they have to look for the card by hand or type the PIN. (2) The docs check of the main branch fails on GitHub at every run since 27 December 2026, when the command for lost devices landed without a page that names it. Whoever looks for the command does not find it.
2. **Smallest change:** (1) Inside an app that offers it, the page asks the app to open exactly this card. Everywhere else it asks for the notice as before. LIVE: on with the installation; the app gets its part with its own update. (2) Five added lines in two pages: one in the list of commands, one short section in the page about several machines. LIVE: with the next build of the documentation.
3. **Left out:** (1) The decision is not made in the page. The app shows the card and asks for Face ID or the passcode, the server checks that answer, and the page only reads the result. (2) Running this check before a change lands. It belongs to the landing tools and is a change of its own.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Inside the app, Approve on your phone opens the card | group-card-in-the-app-and-lost-devices-docs.md | upgrades/side-effects/card-in-the-app-and-lost-devices-docs.eli16.md |
| The docs describe the command for lost devices | group-card-in-the-app-and-lost-devices-docs.md | upgrades/side-effects/card-in-the-app-and-lost-devices-docs.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets the page open a card in the app that shows it and one describes a command in the documentation, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the card in the app a revert does. For the two pages a revert does.

## Side-effects questions

1. **Over-block:** An app that offers the card but cannot show it leaves the person with the PIN or a second tap; the page says so. None is known; only pages change.
2. **Under-block:** An app without the new part still sends the notice as before. The command works only in Terminal on the Mac; the pages say so.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only the answer that the server has checked decides; a word from the app decides nothing. The pages give no right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The page hands the app only the reference of the card; the server decides as before. The docs check reads the two pages.
6. **External surfaces:** A new request from the Work page to the app that shows it; Two pages of the public documentation.
7. **Multi-machine posture:** The card opens on the phone in the hand; the decision is stored where it was stored before. The pages change nothing on a machine.
8. **Rollback cost:** revert the commit, or one member's files. The page asks for a notice again; decided cards stay decided. The section leaves the pages again and the docs check fails again.

## Framework generality

The page belongs to the dashboard and is the same for every framework. The documentation is the same for every framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The card in the app, joined with main, on 27 December 2026: without the repair but with the new tests 61 of 69 cases of the three test files pass and exactly eight fail. With it all 20063 cases of the 192 named files pass; 3 more about voice notes are switched off in main itself.
- The docs check on 27 December 2026: main alone names 23 of 58 commands and fails; joined with this change it names 24 of 58 and passes. No program and no test changes.

## 6b. Operator-surface quality

The step on the Work page says another sentence inside the app. Two pages of the documentation have five more lines.

## 6c. Delight the user

The card you want to approve opens in your hand.

The pictures come from a real browser with invented content.

A card decided inside the app. Phone:

Before: upgrades/side-effects/shots/card-opens-in-the-app/before-asks-for-a-notice-390.png
After: upgrades/side-effects/shots/card-opens-in-the-app/after-check-in-the-app-390.png

When the card was closed: upgrades/side-effects/shots/card-opens-in-the-app/after-closed-open-again-390.png

When it is decided: upgrades/side-effects/shots/card-opens-in-the-app/after-decided-390.png

A card decided inside the app. Computer:

Before: upgrades/side-effects/shots/card-opens-in-the-app/before-asks-for-a-notice-1280.png
After: upgrades/side-effects/shots/card-opens-in-the-app/after-check-in-the-app-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The page reads the card again after the app closes; no timer is added on the server. The pages add no timer.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The notice went to the phone also when the page was open on it; now the app opens the card there. The command stood in no page; now two pages name it.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the card in the app; one run for the documentation), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, two possible points, both answered in the review record, One completed run on 27 December 2026, two points about the command itself, none changes the pages.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/card-opens-in-the-app/before-asks-for-a-notice-390.png, upgrades/side-effects/shots/card-opens-in-the-app/after-check-in-the-app-390.png, upgrades/side-effects/shots/card-opens-in-the-app/after-closed-open-again-390.png, upgrades/side-effects/shots/card-opens-in-the-app/after-decided-390.png, upgrades/side-effects/shots/card-opens-in-the-app/before-asks-for-a-notice-1280.png, upgrades/side-effects/shots/card-opens-in-the-app/after-check-in-the-app-1280.png. The step before: "Waiting for your phone. Tap the notice, check the card and confirm there." After: "Check the card in the app and confirm there." When the card was closed: "The card closed. You can open it again." with the button above "Use your PIN instead". When it is decided: "Decided on your phone." and the card stands under With the agent. On the phone the rows of the card scroll above the sentence; no button is cut off.

## Member: Inside the app, Approve on your phone opens the card at once

- **Harm:** whoever opens the Work page inside the app and taps "Approve on your phone" is told to wait for a notice on the very phone they are holding. If the notice comes late or not at all, they have to look for the card by hand or type the PIN.
- **Smallest change:** inside an app that offers it, the page asks the app to open exactly this card. Everywhere else it asks for the notice as before.
- **Left out on purpose:** the decision is not made here. The app shows the card and asks for Face ID or the passcode, the server checks that answer, and the page only reads the result. The app gets this ability with its own update.

### Summary of the change

work-model.js puts together what the app may be told: the card, the step and the version that was shown, or nothing at all if the card changed. work.js gives it to the app and then reads the card from the server.

### Decision-point inventory

Two, by fixed rules. May this card be opened in the app? Only if it is the same card in the same version. Was it decided? Only the server says so.

### 1. Over-block

A card that changed after it was shown has to be read again first, even if only a small word changed. That is meant.

### 2. Under-block

None known. The page decides nothing; an app that said something untrue would change nothing on the card.

### 3. Level-of-abstraction fit

Simplest sound route: the page, at the one step where it already offered the phone.

### Framework generality

The page speaks with the server and the app, not with a framework. It is the same for agents on claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

None is added. Agent proposes, operator approves: the page opens a card, and the check of the server on the answer of the phone decides, as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The limit on notices is not touched, because this way sends none. The PIN way beside it is the same as before.

### 6. External surfaces

One step on the Work page, only inside an app that offers it. Three short sentences are new.

### 6b. Operator-surface quality

The sheet keeps its one task: decide this card. What the card asks stands above the buttons and stays in sight. Agent proposes, operator approves: the page only opens the card, and the owner confirms in the app. The sentence says what to do now, and the PIN stays beside it as the quiet second way. Nothing runs off the side at 390 or 1280 pixels.

### 6c. Delight the user

Nobody waits for a bell on the phone they are holding.

1. Clear visual hierarchy: what is asked, then one sentence, then the buttons.
2. One obvious next action: the card in the app; after closing it, the same button again.
3. Calm spacing and type: one sentence at a time.
4. No internal ids or raw formatting: plain words only.
5. Polish matched across surfaces: the same words and buttons as on the computer.

The pictures come from the real page in a real browser, with an invented card and a stand-in for the app.

- Before: upgrades/side-effects/shots/card-opens-in-the-app/before-asks-for-a-notice-390.png

![Before. Phone](shots/card-opens-in-the-app/before-asks-for-a-notice-390.png)

- Before: upgrades/side-effects/shots/card-opens-in-the-app/before-asks-for-a-notice-1280.png

![Before. Wide window](shots/card-opens-in-the-app/before-asks-for-a-notice-1280.png)

- After: upgrades/side-effects/shots/card-opens-in-the-app/after-check-in-the-app-390.png

![After. Phone](shots/card-opens-in-the-app/after-check-in-the-app-390.png)

- After: upgrades/side-effects/shots/card-opens-in-the-app/after-check-in-the-app-1280.png

![After. Wide window](shots/card-opens-in-the-app/after-check-in-the-app-1280.png)

- After, the card was closed: upgrades/side-effects/shots/card-opens-in-the-app/after-closed-open-again-390.png

![After, the card was closed. Phone](shots/card-opens-in-the-app/after-closed-open-again-390.png)

- After, the card was closed: upgrades/side-effects/shots/card-opens-in-the-app/after-closed-open-again-1280.png

![After, the card was closed. Wide window](shots/card-opens-in-the-app/after-closed-open-again-1280.png)

- After, the server cannot be read: upgrades/side-effects/shots/card-opens-in-the-app/after-checking-390.png

![After, the server cannot be read. Phone](shots/card-opens-in-the-app/after-checking-390.png)

- After, the server cannot be read: upgrades/side-effects/shots/card-opens-in-the-app/after-checking-1280.png

![After, the server cannot be read. Wide window](shots/card-opens-in-the-app/after-checking-1280.png)

- After, decided: upgrades/side-effects/shots/card-opens-in-the-app/after-decided-390.png

![After, decided. Phone](shots/card-opens-in-the-app/after-decided-390.png)

- After, decided: upgrades/side-effects/shots/card-opens-in-the-app/after-decided-1280.png

![After, decided. Wide window](shots/card-opens-in-the-app/after-decided-1280.png)

### 7. Multi-machine posture

The page and the app are on the same phone. Nothing new is stored, and the card is read from the server as before, also when it lives on another machine.

### 8. Rollback cost

Revert the commit. The page then asks for the notice again. No stored data changes.

### Conclusion

In a real browser with an invented card and a stand-in for the app, the page opens exactly this card and believes only the server. It has not been seen in the app yet. Nothing was counted. The way through the notice was read in the code of the page. Before relying on this change, walk through the decision in the actual app on a simulated phone and verify the recorded result.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One tap opens one card. Reading ends after ten minutes or when the sheet closes.

### Evidence pointers

tests/unit/console-work-ask-kind.test.ts, tests/integration/work-board-routes.test.ts, tests/e2e/phone-work-cards-alive.test.ts. Nothing was counted. The way through the notice was read in the code of the page. Before relying on this change, walk through the decision in the actual app on a simulated phone and verify the recorded result.

### Seen before

- **Searched:** the step on the Work page that offers the phone, the reading of the card afterwards, and what the app can take from a page.
- **Found:** the page knew only one way, the notice, no matter where it was open.
- **Not a repeat:** the change below this one brought the phone and the notice; eight new cases fail without this one.
- **Honest limit:** shown in a real browser with an invented card and a stand-in for the app, not in the app yet. It is to be tried in a simulated phone before anybody relies on it.

### Constitution check

One completed run on 27 December 2026 at 12:50 Pacific, 113 standards, two possible points:

- **Judgment Within Floors, the ten minutes:** this limit is the existing one of the step below and is not changed. It ends only the reading on the open sheet, never the decision. A decision made after eleven minutes is checked and recorded by the server like any other, and the page shows it the next time it reads the card. Until then the page does not say that nothing was decided. It says "No answer yet", or, if the app has closed the card, that it could not confirm the result and that the card should be looked at first.
- **Live-User-Channel Proof Before Done:** right, and this record does not call it proven. The cases and pictures use a stand-in for the app. Apps in use today do not offer this way, so everybody still gets the notice after the installation. Still to come, before anybody relies on it: a walk with the real app in a simulated phone, from the tap to the decision that the server shows.

### Second-pass review

**Reviewer:** No Security Stalls, a session that wrote neither the change nor this record, read the code on 27 December 2026.

**Verdict:** PASS

1. The page hands over only which card, which step and which version was shown. It hands over no answer, no proof and no text of the card.
2. No word from the app counts as a decision. Only the server's own record does.
3. After the app closes the card, the page offers it again only when it can read that nothing was decided. An earlier version offered it also when the server could not be read; that was corrected on the same day, with its own case.
4. The eight planned cases fail without the change.

**Pictures reviewed (Design Standards, which did not write the change):** before-asks-for-a-notice-390.png, before-asks-for-a-notice-1280.png, after-check-in-the-app-390.png, after-check-in-the-app-1280.png, after-closed-open-again-390.png, after-closed-open-again-1280.png, after-checking-390.png, after-checking-1280.png, after-decided-390.png and after-decided-1280.png, opened by the reviewer of the pictures on 27 December 2026. Nothing runs off the side and no button is covered. The reviewer asked whether a long card can be scrolled clear of the buttons at 390 pixels; measured in the real page, it can in all four states, with 32 pixels to spare. The card in the pictures is invented.

Two proposals for words are noted and not taken into this change: "Open card again" on the button after the card was closed, and "Please wait while we check whether your decision was recorded." while the result is unknown. Neither changes what is recorded or claimed.

Tier 1. Runtime file: dashboard/console/work.js, dashboard/console/work-model.js. Test file: tests/unit/console-work-ask-kind.test.ts, tests/integration/work-board-routes.test.ts, tests/e2e/phone-work-cards-alive.test.ts.

- **Harm removed.** Whoever opens the Work page inside the app and taps "Approve on your phone" is told to wait for a notice on the very phone they are holding. If the notice comes late or not at all, they have to look for the card by hand or type the PIN.
- **Smallest change.** Inside an app that offers it, the page asks the app to open exactly this card. Everywhere else it asks for the notice as before.
- **Left out on purpose.** The decision is not made here. The app shows the card and asks for Face ID or the passcode, the server checks that answer, and the page only reads the result. The app gets this ability with its own update.
- **Over-block and under-block.** Over-block: a card that changed since it was shown is not opened. Under-block: none known.
- **Failure.** If the app does not answer, the page keeps reading the card for at most ten minutes and then says "No answer yet", or that it could not confirm the result. If the app cannot open the card, it can be tried again. The PIN stays.
- **Does the server wait?** The page reads the card every three seconds while its sheet is open, at most ten minutes, as before.
- **Layer and authority.** None is added. Agent proposes, operator approves: the page opens a card, and the check of the server on the answer of the phone decides, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page and the app are on the same phone. Nothing new is stored, and the card is read from the server as before, also when it lives on another machine.
- **External surfaces.** One step on the Work page, only inside an app that offers it. Three short sentences are new.
- **Rollback.** Revert the commit. The page then asks for the notice again. No stored data changes.
- LIVE: on with the installation.

### Seen before

- **Searched:** the step on the Work page that offers the phone, the reading of the card afterwards, and what the app can take from a page.
- **Found:** the page knew only one way, the notice, no matter where it was open.
- **Not a repeat:** the change below this one brought the phone and the notice; eight new cases fail without this one.
- **Honest limit:** shown in a real browser with an invented card and a stand-in for the app, not in the app yet. It is to be tried in a simulated phone before anybody relies on it.

### Constitution check

One completed run on 27 December 2026 at 12:50 Pacific, 113 standards, two possible points:

- **Judgment Within Floors, the ten minutes:** this limit is the existing one of the step below and is not changed. It ends only the reading on the open sheet, never the decision. A decision made after eleven minutes is checked and recorded by the server like any other, and the page shows it the next time it reads the card. Until then the page does not say that nothing was decided. It says "No answer yet", or, if the app has closed the card, that it could not confirm the result and that the card should be looked at first.
- **Live-User-Channel Proof Before Done:** right, and this record does not call it proven. The cases and pictures use a stand-in for the app. Apps in use today do not offer this way, so everybody still gets the notice after the installation. Still to come, before anybody relies on it: a walk with the real app in a simulated phone, from the tap to the decision that the server shows.

### Framework generality

The page speaks with the server and the app, not with a framework. It is the same for agents on claude-code, codex-cli, gemini-cli or another framework.

## Member: The docs describe the command that reports lost devices

### Three questions

1. **Harm removed, and how often:** the docs check of the main branch fails on GitHub at every run since 27 December 2026, 17:49 Pacific, when the command `instar device-loss` landed without a page that names it. It was the only failed run among the last 60 on the main branch. Whoever looks for the command does not find it.
2. **Smallest change:** five added lines in two pages: one in the list of commands, one short section in the page about several machines.
3. **Left out on purpose:** running this check before a change lands. The reviewer proposed it, because the share of several other parts also stands close to its floor. It belongs to the landing tools and is a change of its own.

### What is known and what is inferred

- Known: measured with the check itself on the main branch: 59 percent of the commands before, 60 after, and the floor is 60.
- Known: the version this change is packed on does not hold the command yet. There the check passes with and without the change, so the proof is the tree joined with the main branch: 23 of 58 commands before and exit code 1, 24 of 58 after and exit code 0.
- Known: a command counts as documented only when two pages name it. One page counts half.
- Known: the text follows the release note of the command and its code.
- Not tried: the command itself, which asks for a confirmation on a real Mac.

### What changes

- `site/src/content/docs/reference/cli.md`: one line with the command and its three actions.
- `site/src/content/docs/features/multi-machine.md`: a section on reporting lost devices.

### 1. Over-block

None.

### 2. Under-block

The share stands exactly at the floor. The next command without a page makes the check fail again, and that is its purpose.

### 3. Level-of-abstraction fit

In the pages the check reads.

### 4. Signal vs authority compliance

No permission is touched. The page says that a report leaves access unchanged.

### 4b. Judgment-point check

None.

### 5. Interactions

The two pages are read by the docs check and by the build of the website. No program reads them.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

None beyond a page that answers the question.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: the check passes because the command is described. Lowering the floor is out: that would hide the next gap. Failure prevented: a check that is red all the time, so that nobody sees a new fault in it. Guard: the docs check itself.

### 7. Multi-machine posture
machine-local BY DESIGN: No effect on machines: only pages of the website change. Reason: the text is the same everywhere.

### Team posture
Who may see: everybody, the pages are public. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the docs, the README and the skills for the name of the command
- **Found:** only the program itself names it
- **Differs:** the other commands for several machines stand in both pages.

### Constitution check

run once on 27 December 2026, 18:16 (Pacific time), on the text before this answer; two points raised, none changes the pages.
- Both points concern the command, not the pages: it works only in Terminal on the Mac, so the owner cannot report from a phone and the agent cannot do it for them. That is how the command landed. The pages say it plainly instead of hiding it; whether a way from the phone is wanted is a question for the owner of the command.

### Second-pass review

**Reviewer:** No Security Stalls (non-author), 27 December 2026. VERDICT: PASS. Each sentence was held against the program: who may use the command, that the Mac verifies each change, that access stays unchanged, what status and withdraw do. Measured again: 59 percent before, 60 after.
