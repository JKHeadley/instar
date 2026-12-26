# Side-Effects Review — Group: the update notice asks one question, and the pairing page shows a fresh list

**Version / slug:** `group-one-question-and-a-fresh-list`

**Change class:** correction — corrects: observed: a review of the update notice on 26 December 2026 found a request for a lasting permission beside the choice of one update; on 26 December 2026, seen in Chrome with made-up devices, a phone that was still paired kept the line that the owner was asked, and no Remove button, until the page was loaded anew — surface: the update notice when automatic updates are off and the list of paired devices on the pairing page

1. **Harm, one per member:** (1) The notice about a new version asked for two decisions at once: whether to install it, and whether to turn on automatic updates for good. No unintended installation is known. (2) After the owner was asked to confirm the removal of a phone, its row stayed as it was. If the phone was still paired, neither Check again nor a new unlock brought the Remove button back. No real case is known.
2. **Smallest change:** (1) The notice asks one question about the version that is available, and says that automatic updates stay off. (2) Check again and a new unlock forget that the owner was asked, and the page shows what the list says.
3. **Left out:** (1) How an update is installed, the setting for automatic updates, where the notice goes, and how a repeat is held back. (2) The server, who confirms a removal, the words after a removal, and the Devices tab of the dashboard.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The notice asks about one version and leaves automatic updates off | group-one-question-and-a-fresh-list.md | upgrades/side-effects/one-question-and-a-fresh-list.eli16.md |
| A device that is still paired gets its Remove button back | group-one-question-and-a-fresh-list.md | upgrades/side-effects/one-question-and-a-fresh-list.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing a person reads: a notice that asked for too much, and a row that never changed. They are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** If a newer version appears before the answer, an installation without a named version can install the newer one. The page is not told whether the question to the owner is still open, and does not guess.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Installing one version and changing the setting stay two separate actions. The regular read of the list leaves the row alone until the person presses something.
6. **External surfaces:** the text of the update notice; the list of paired devices on the pairing page.
7. **Multi-machine posture:** as in the members' records: each machine writes about itself, and the page talks to one machine.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The update notice and the pairing page are the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The update notice: without the change exactly the one planned case fails. With it, joined with the main branch of 26 December, 2223 unit, 169 integration and 59 end-to-end cases pass, none skipped.
- The pairing page: without the change exactly the two planned cases fail. With it all 210 cases of the named files pass, none skipped.

## 6b. Operator-surface quality

No button is added or moved. The update notice has a new, shorter text with one question. On the pairing page the button Remove comes back after Check again. No internal word is shown, and at 390 pixels nothing runs off the side.

## 6c. Delight the user

A notice asks one thing, and a row shows what is true now.

The pictures show made-up devices in Chrome on 26 December 2026, no live agent and no physical phone.

After Check again, the phone is still paired, phone:

Before: upgrades/side-effects/shots/check-again-brings-the-remove-button-back/before-check-again-390.png
After: upgrades/side-effects/shots/check-again-brings-the-remove-button-back/after-check-again-390.png

After Check again, the phone is still paired, computer:

Before: upgrades/side-effects/shots/check-again-brings-the-remove-button-back/before-check-again-1280.png
After: upgrades/side-effects/shots/check-again-brings-the-remove-button-back/after-check-again-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The notice starts no installation.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the update notice, four possible points, all answered in the record, one run for the pairing page, two possible points, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the page), each one opened:** upgrades/side-effects/shots/check-again-brings-the-remove-button-back/before-check-again-390.png, upgrades/side-effects/shots/check-again-brings-the-remove-button-back/after-check-again-390.png, upgrades/side-effects/shots/check-again-brings-the-remove-button-back/before-check-again-1280.png, upgrades/side-effects/shots/check-again-brings-the-remove-button-back/after-check-again-1280.png. The words are as the record says, and nothing is cut at the side.

## Agent proposes, operator approves

The change approves nothing. An update is installed only when the owner asks for it, and a removal that needs the owner still waits for the yes of the owner.

## Member: The update notice asks one question

- **Harm:** The notice offered to change a lasting setting while asking about a single installation. A review found the wording. There is no report of an unintended installation.
- **Smallest change:** Ask one question about the available release and explain that automatic updates would stay off.
- **Left out on purpose:** The installer, update settings, notification destination and repeat suppression are unchanged.

### Summary of the change

The wording now asks about installing an update and leaves the choice of future automatic updates separate.

### Decision-point inventory

The agent instructions still explain how to turn on automatic updates separately. The older design document describes a previous notice.

### 1. Over-block

There is no new restriction on manual installation.

### 2. Under-block

If a newer release appears before the reply, an installation without a specified version can install that newer release. This wording change adds no version lock.

### 3. Level-of-abstraction fit

Simplest sound route: The existing decision to notify still depends on the automatic update setting.

### Framework generality

An offer to install one release should ask only about that release.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A manual installation and changing the preference remain separate actions.

### 6. External surfaces

With the test versions the notice reads “I'm running v0.9.8. Auto-updates are off. Would you like me to install v0.9.9 now? This would leave auto-updates off.”

### 7. Multi-machine posture

The notice still describes the version on the computer checking for updates.

### 8. Rollback cost

Reverting restores the old wording without changing saved settings.

### Conclusion

Only the wording of the question changes. Read the next notice when automatic updates are off. It should name both versions and ask one question.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Sending the notice leaves the update pending. Neither the setting nor the installation changes on its own.

### Evidence pointers

tests/unit/graceful-updates-phase2.test.ts. Read the next notice when automatic updates are off. It should name both versions and ask one question.

### Seen before

- **Searched:** update messages, both ways of installing, agent instructions, tests and published help.
- **Found:** the setup instructions already explain how to change the setting separately.
- **Changed:** the notice and its expected wording.

### Constitution check

One completed run on 26 December 2026 at 09:23 Pacific checked 113 standards. The result was four possible concerns, all addressed below.

- **Agent proposes, operator approves.** The message asks about the displayed version. It does not interpret an answer or start an installation. Consent to one release does not cover another. The existing local version option on POST /updates/apply can request that specific release. An unversioned installation can resolve a newer release, so the notice does not promise an automatic install on reply.
- **Live delivery.** The test observes the outgoing text at the messaging adapter with an invented update. It does not prove delivery on a live device. The next real notice after installation remains to be checked.
- **Simplest route.** The request is to remove the invitation to change a lasting setting. Removing that invitation and checking the exact question is sufficient. Neither a new handler nor a change to release selection is included.
- **Team posture.** Readers of the configured updates topic see the notice. Only the operator or an authorized maintainer may authorize installation. Seeing the notice grants no rights. The delivery and authorization rules are unchanged.

### Second-pass review

**Reviewer:** No Security Stalls
**Verdict:** PASS on the code at 249f6ec6. The timing, repeat marker, installer and preference are unchanged. One Decision Card approved the exact message. With the test versions it reads “I'm running v0.9.8. Auto-updates are off. Would you like me to install v0.9.9 now? This would leave auto-updates off.”

Tier 1. Runtime file: src/core/AutoUpdater.ts. Test file: tests/unit/graceful-updates-phase2.test.ts.

- **Harm removed.** The notice offered to change a lasting setting while asking about a single installation. A review found the wording. There is no report of an unintended installation.
- **Smallest change.** Ask one question about the available release and explain that automatic updates would stay off.
- **Left out on purpose.** The installer, update settings, notification destination and repeat suppression are unchanged.
- **Over-block and under-block.** The notice makes no change to the setting.
- **Failure.** No new action runs when the notice is sent. The existing manual installer retains its checks and refusals.
- **Does the server wait?** The reminder marker lives in memory and stores no version. Restarting can repeat a notice, and a newer release can become pending without a new notice.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The notice still describes the version on the computer checking for updates.
- **External surfaces.** With the test versions the notice reads “I'm running v0.9.8. Auto-updates are off. Would you like me to install v0.9.9 now? This would leave auto-updates off.”
- **Rollback.** Reverting restores the old wording without changing saved settings.

### Seen before

- **Searched:** update messages, both ways of installing, agent instructions, tests and published help.
- **Found:** the setup instructions already explain how to change the setting separately.
- **Changed:** the notice and its expected wording.

### Constitution check

One completed run on 26 December 2026 at 09:23 Pacific checked 113 standards. The result was four possible concerns, all addressed below.

- **Agent proposes, operator approves.** The message asks about the displayed version. It does not interpret an answer or start an installation. Consent to one release does not cover another. The existing local version option on POST /updates/apply can request that specific release. An unversioned installation can resolve a newer release, so the notice does not promise an automatic install on reply.
- **Live delivery.** The test observes the outgoing text at the messaging adapter with an invented update. It does not prove delivery on a live device. The next real notice after installation remains to be checked.
- **Simplest route.** The request is to remove the invitation to change a lasting setting. Removing that invitation and checking the exact question is sufficient. Neither a new handler nor a change to release selection is included.
- **Team posture.** Readers of the configured updates topic see the notice. Only the operator or an authorized maintainer may authorize installation. Seeing the notice grants no rights. The delivery and authorization rules are unchanged.

### Framework generality

An offer to install one release should ask only about that release.

## Member: On the pairing page, Check again brings Remove back

- **Harm:** after the owner was asked to confirm a removal, the row of that phone kept "Not removed yet. The owner was asked." for as long as the page stayed open. Check again and a new unlock did not change it, also when the phone was still paired, so Remove did not come back. Seen in Chrome with made-up devices on 26 December 2026. No real case is known.
- **Smallest change:** Check again and a new unlock each forget that the owner was asked, one short statement in each place. The page then shows what the list says.
- **Left out on purpose:** the server, who confirms a removal, the words after a removal, and the Devices tab of the dashboard, which already behaves this way after a change of its own.

### Summary of the change

dashboard-pair/pair.js: Check again takes the device out of the set of devices the owner was asked about before it reads the list, and forget(), which runs when the unlock ends, empties the set. The comment beside the set says the same. Tier 1.

### Decision-point inventory

None. The page only shows; the server decides about every removal as before.

### 1. Over-block

None. The change takes a restriction of the page away.

### 2. Under-block

While the owner has not answered, a person can ask again after Check again or a new unlock. The server keeps one open question for each device: a new one ends the earlier one. The page is not told whether a question is still open and does not guess.

### 3. Level-of-abstraction fit

Simplest sound route: the page that keeps the note. The server does not need to know it.

### Framework generality

No difference: the page is the same for claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The regular read of the list, every few seconds, leaves the note alone, so the row stays calm until the person presses something. The words and the button are those the Devices tab uses.

### 6. External surfaces

The list of paired devices on the pairing page.

### 6b. Operator-surface quality

The row says what the list says after the tap. No raw values or ids are added. At 390 pixels nothing runs off the side.

Agent proposes, operator approves: this is unchanged. A removal that needs the owner still waits for the yes of the owner in the private chat; the page only offers the button again.

### 6c. Delight the user

The person is not left with a row that never changes.

1. Clear visual hierarchy: the name of the device first, its state below it, one button beside it.
2. One obvious next action: Remove, or Check again right after the owner was asked.
3. Calm spacing and type: the same row and the same button style as before.
4. No internal ids or raw formatting: the sentences are plain words.
5. Polish matched across surfaces: phone and computer behave the same, and the same as the Devices tab of the dashboard.

The pictures show the old and the new page in Chrome on 26 December 2026, after Remove and then Check again, with made-up devices. They do not show a live agent or a physical phone, and no real device was removed.

After Check again, the phone is still paired. Phone

- Before: upgrades/side-effects/shots/check-again-brings-the-remove-button-back/before-check-again-390.png

![Before: After Check again, the phone is still paired. Phone](shots/check-again-brings-the-remove-button-back/before-check-again-390.png)

- After: upgrades/side-effects/shots/check-again-brings-the-remove-button-back/after-check-again-390.png

![After: After Check again, the phone is still paired. Phone](shots/check-again-brings-the-remove-button-back/after-check-again-390.png)

After Check again, the phone is still paired. Computer

- Before: upgrades/side-effects/shots/check-again-brings-the-remove-button-back/before-check-again-1280.png

![Before: After Check again, the phone is still paired. Computer](shots/check-again-brings-the-remove-button-back/before-check-again-1280.png)

- After: upgrades/side-effects/shots/check-again-brings-the-remove-button-back/after-check-again-1280.png

![After: After Check again, the phone is still paired. Computer](shots/check-again-brings-the-remove-button-back/after-check-again-1280.png)

### 7. Multi-machine posture

The page talks to one machine, as before. The note that the owner was asked lives in the open page only and is not stored on any machine.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

After Check again or a new unlock, the row shows what the list says. Seen in Chrome with made-up devices at two sizes on 26 December 2026. No time was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One read for one tap, as before. No timer and no repeat by itself.

### Evidence pointers

tests/unit/dashboard-pair-page.test.ts. Seen in Chrome with made-up devices at two sizes on 26 December 2026. No time was measured.

### Seen before

- **Searched:** both pages with a Remove button, every use of the note that the owner was asked, the tests of both pages and open changes on the same file.
- **Found:** the same point was found and repaired in the Devices tab of the dashboard. The pairing page has its own copy of this note.
- **Not a repeat:** the change of the Devices tab does not touch the pairing page.

### Constitution check

One completed run, 113 standards, two possible points, both answered here; the code stays.

- **Can the owner be asked again while the first question is open?** Only by the tap of a person, never by the agent or by the page itself: Check again reads, and Remove then asks for a confirmation before it sends anything. The server keeps one open question for each device, so a new one ends the earlier one and they do not pile up. Without this, a person whose phone is still paired has no way to ask again before loading the page anew.
- **Is the same fault in two pages treated as two separate things?** No. It is the same fault, and it was searched for in both pages with a Remove button. Each page keeps its own short note, and both now drop it at the same two moments. One shared piece of code for the two pages would be a larger change than two short statements and is not made here.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the code.

**Verdict:** PASS on the final code, on 26 December 2026, by reading the change. The proof is the run named in this record, not this reading.

1. The behaviour is the same as in the Devices tab of the dashboard.
2. The note that the owner was asked is cleared only when the page locks and by the person's own tap.
3. Check again itself sends no request for a removal.

Ladder Operations looked at all four pictures: PASS. Afterwards they were cropped to the content. Pictures the reviewer names: before-check-again-390.png, before-check-again-1280.png, after-check-again-390.png, after-check-again-1280.png.

Tier 1. Runtime file: dashboard-pair/pair.js. Test file: tests/unit/dashboard-pair-page.test.ts.

- **Harm removed.** After the owner was asked to confirm a removal, the row of that phone kept "Not removed yet. The owner was asked." for as long as the page stayed open. Check again and a new unlock did not change it, also when the phone was still paired, so Remove did not come back. Seen in Chrome with made-up devices on 26 December 2026. No real case is known.
- **Smallest change.** Check again and a new unlock each forget that the owner was asked, one short statement in each place. The page then shows what the list says.
- **Left out on purpose.** The server, who confirms a removal, the words after a removal, and the Devices tab of the dashboard, which already behaves this way after a change of its own.
- **Over-block and under-block.** A person who presses Check again while the question is still open can ask the owner a second time by pressing Remove. That needs two taps and the question of the page before a removal, and the new question ends the earlier one.
- **Failure.** If the list cannot be read, the page says so, as before. The next read that works shows the devices with their Remove buttons.
- **Does the server wait?** No. Nothing on the server changes.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page talks to one machine, as before. The note that the owner was asked lives in the open page only and is not stored on any machine.
- **External surfaces.** The list of paired devices on the pairing page.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** both pages with a Remove button, every use of the note that the owner was asked, the tests of both pages and open changes on the same file.
- **Found:** the same point was found and repaired in the Devices tab of the dashboard. The pairing page has its own copy of this note.
- **Not a repeat:** the change of the Devices tab does not touch the pairing page.

### Constitution check

One completed run, 113 standards, two possible points, both answered here; the code stays.

- **Can the owner be asked again while the first question is open?** Only by the tap of a person, never by the agent or by the page itself: Check again reads, and Remove then asks for a confirmation before it sends anything. The server keeps one open question for each device, so a new one ends the earlier one and they do not pile up. Without this, a person whose phone is still paired has no way to ask again before loading the page anew.
- **Is the same fault in two pages treated as two separate things?** No. It is the same fault, and it was searched for in both pages with a Remove button. Each page keeps its own short note, and both now drop it at the same two moments. One shared piece of code for the two pages would be a larger change than two short statements and is not made here.

### Framework generality

No difference: the page is the same for claude-code, codex-cli and gemini-cli.
