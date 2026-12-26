# Side-Effects Review — Group: a phone on another machine is removed only when that machine confirms, Devices shows phones and browsers apart, and one silent machine no longer hides second copies of files

**Version / slug:** `group-confirmed-removal-and-kinds-of-devices`

**Change class:** correction — corrects: observed: on 26 December 2026, read in the code and tried with made-up machines, a removal passed to another machine was reported as done without the confirmation of the machine that holds the phone; the Devices rename combined browser and phone entries and labeled browsers as computers; a notice open since 25 November 2026 said it could not tell whether app files have a second copy, although another machine held every file — surface: the answer to a removal and the Devices tab and the Devices tab and the pairing page and the notice about second copies

1. **Harm, one per member:** (1) When another machine of the same agent held a phone, its removal could be reported as done although that machine had not confirmed it. No real case is known. (2) Both pages listed every entry under one heading, and a browser on a computer carried the same word as the desktop app: Computer. (3) The notice "Cannot tell whether app files have a second copy" could not close while one machine sent no list of its files, although another machine held every file.
2. **Smallest change:** (1) A removal that was passed on counts only when the machine that holds the phone says so and its own list shows it. The Devices tab reads the list before it says "Removed." (2) A browser is called a browser, and the rows stand under Phones, Browsers, Computers and Other devices. (3) A file in the fresh list of one other machine counts as copied. The count stays unknown while a file is in no fresh list and a machine is silent.
3. **Left out:** (1) Who may remove a device, pairing, how machines reach each other, and the stored records. (2) Which devices are listed, how many are counted, who may remove one and how a removal is confirmed. (3) The two-hour limit for a fresh list, the copying of files, and the notice about files that exist on one machine only.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A removal passed to another machine counts only when that machine confirms it and its own list agrees | group-confirmed-removal-and-kinds-of-devices.md | upgrades/side-effects/confirmed-removal-and-kinds-of-devices.eli16.md |
| The Devices tab and the pairing page show phones, browsers and computers under their own headings | group-confirmed-removal-and-kinds-of-devices.md | upgrades/side-effects/confirmed-removal-and-kinds-of-devices.eli16.md |
| The notice about app files without a known second copy closes once another machine lists every file | group-confirmed-removal-and-kinds-of-devices.md | upgrades/side-effects/confirmed-removal-and-kinds-of-devices.eli16.md |

The first two members share dashboard/phones.js, in different places: one chooses the words and the button after a removal, the other orders the rows under headings. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing: a removal that was reported too early, a list that mixed browsers and computers, and a notice that could not close. Each works without the others. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A second removal of the same phone while the first is still on its way is answered with "not confirmed yet" and can be repeated a moment later.
2. **Under-block:** A machine is believed when its own list shows the phone as removed; there is no further proof. A device of an older agent that names no kind stands under Other devices. A list is up to two hours old, so a copy lost within that time still counts, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** the first two members share dashboard/phones.js, but no function. Joined, a phone whose removal waits for the owner stands under Phones with Check again, and the browser and the computer keep Remove. While versions are mixed, an older machine is believed only when its list agrees; every other answer counts as not confirmed. The headings only order the rows; the row itself, with its button, comes from the same function as before. The notice about second copies reads the same lists as before and compares each file with every fresh one.
6. **External surfaces:** the answer to a removal, the list of devices over all machines, which now carries the state of each device, and the words of the Devices tab after a removal; the headings and the word Browser on two pages; the notice about second copies, which now says how many files are unclear.
7. **Multi-machine posture:** as in the members' records: a removal on another machine counts only with the answer and the list of that machine, also while versions are mixed; each page shows the list it receives; each machine counts its own files against the lists of the others.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The Devices pages, the removal of a device and the lists of files are the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- A phone on another machine: without the change 19 of the 22 new cases fail, as planned. With it, joined with main of 26 December, 1322 unit, 982 integration and 35 end-to-end cases pass, none skipped.
- Phones and browsers apart: without the change exactly the four planned cases fail (43 of 47 unit cases pass). With it 55 unit and 34 integration cases pass, none skipped.
- Second copies: with the old rule put back, exactly the new case fails (30 of 31 cases of its file pass). With the change, 500 unit, 53 integration and 10 end-to-end cases pass, none skipped.

## 6b. Operator-surface quality

The line after a removal says what is true. The notice about second copies names the number of unclear files. A row whose removal waits for the owner offers Check again in place of Remove. Headings name the kind of device and appear only above a row. No raw values or ids are added, and at 390 pixels nothing runs off the side.

## 6c. Delight the user

The person who removes a lost phone can trust the word Removed, and finds the right row at once.

The pictures show made-up devices in Chrome on 26 December 2026, no live dashboard and no real device.

The list does not show the removal yet (first change alone), phone:

Before: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-list-does-not-agree-390.png
After: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-list-does-not-agree-390.png

The list does not show the removal yet (first change alone), computer:

Before: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-list-does-not-agree-1280.png
After: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-list-does-not-agree-1280.png

The owner was asked to confirm the removal (first change alone), phone:

Before: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-owner-is-asked-390.png
After: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-owner-is-asked-390.png

The owner was asked to confirm the removal (first change alone), computer:

Before: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-owner-is-asked-1280.png
After: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-owner-is-asked-1280.png

The Devices tab with a browser, a computer and a phone (second change alone), phone:

Before: upgrades/side-effects/shots/devices-by-kind/before-tab-390.png
After: upgrades/side-effects/shots/devices-by-kind/after-tab-390.png

The Devices tab with a browser, a computer and a phone (second change alone), computer:

Before: upgrades/side-effects/shots/devices-by-kind/before-tab-1280.png
After: upgrades/side-effects/shots/devices-by-kind/after-tab-1280.png

The pairing page with the same devices (second change alone), phone:

Before: upgrades/side-effects/shots/devices-by-kind/before-pair-390.png
After: upgrades/side-effects/shots/devices-by-kind/after-pair-390.png

The pairing page with the same devices (second change alone), computer:

Before: upgrades/side-effects/shots/devices-by-kind/before-pair-1280.png
After: upgrades/side-effects/shots/devices-by-kind/after-pair-1280.png

Both changes together on the Devices tab: the same devices, and the removal of the phone waits for the owner, phone:

Before: upgrades/side-effects/shots/devices-by-kind/before-tab-390.png
After: upgrades/side-effects/shots/confirmed-removal-and-devices-by-kind/after-both-390.png

Both changes together on the Devices tab: the same devices, and the removal of the phone waits for the owner, computer:

Before: upgrades/side-effects/shots/devices-by-kind/before-tab-1280.png
After: upgrades/side-effects/shots/confirmed-removal-and-devices-by-kind/after-both-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A removal makes one pass to the other machines and one read of the list afterwards, both with a time limit. The hourly look at the lists of files is unchanged.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the phone on another machine, four possible points, all answered in the record, one run for the two pages, no finding, one run for the second copies, six possible points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the pages), each one opened:** upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-list-does-not-agree-390.png, upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-list-does-not-agree-390.png, upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-list-does-not-agree-1280.png, upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-list-does-not-agree-1280.png, upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-owner-is-asked-390.png, upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-owner-is-asked-390.png, upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-owner-is-asked-1280.png, upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-owner-is-asked-1280.png, upgrades/side-effects/shots/devices-by-kind/before-tab-390.png, upgrades/side-effects/shots/devices-by-kind/after-tab-390.png, upgrades/side-effects/shots/devices-by-kind/before-tab-1280.png, upgrades/side-effects/shots/devices-by-kind/after-tab-1280.png, upgrades/side-effects/shots/devices-by-kind/before-pair-390.png, upgrades/side-effects/shots/devices-by-kind/after-pair-390.png, upgrades/side-effects/shots/devices-by-kind/before-pair-1280.png, upgrades/side-effects/shots/devices-by-kind/after-pair-1280.png, upgrades/side-effects/shots/confirmed-removal-and-devices-by-kind/after-both-390.png, upgrades/side-effects/shots/confirmed-removal-and-devices-by-kind/after-both-1280.png. The words and the buttons are as the record says. In the last pair the heading Phones stands above the phone that waits for the owner, and its button is Check again.

## Agent proposes, operator approves

Nothing new is approved here. Only a person removes a device on these pages, and the question before it stays. For a device that approves changes the owner is asked in the private chat as before; the page now says so and asks nobody a second time.

## Member: A phone on another machine counts as removed only when that machine confirms it

- **Harm:** when a phone was held by another machine of the same agent, its removal could be reported as done without the confirmation of that machine. Read in the code and tried with made-up machines on 26 December 2026. No real case is known. The Devices tab lists only the devices of its own machine, so a removal is passed on mostly for a browser that was replaced or from a list that has grown old.
- **Smallest change:** a passed-on removal counts only when the machine that holds the phone says so and its own list shows the phone as removed. The Devices tab reads the same before it says "Removed."
- **Left out on purpose:** who may remove a device, pairing, how machines reach each other, the stored records and the separate pairing page, which is corrected in a change of its own.

### Summary of the change

mobilePairingRoutes.ts: forwardRevoke counts a peer only for HTTP 200, revoked true, the name of exactly that machine, and a row with status revoked in its own list. A passed-on request is answered for that machine only, and a second pass for the same device does not start while one runs; the note of that is dropped on every way out. The answer that the owner was asked is passed through with fixed words. The list over all machines carries the five known states. phones.js reads that list before it says "Removed." Tier 1.

### Decision-point inventory

The removal route decides whether a removal is confirmed. It has become stricter: less counts as confirmed, and nothing new is allowed. The mark on a passed-on request only stops it from being passed on again and gives no right.

### 1. Over-block

A second removal of the same phone while the first is still being passed on is answered with "not confirmed yet"; it can be repeated a moment later. Remove is not offered for a device the owner was already asked about until Check again, a new sign-in or a reload has read the list again.

### 2. Under-block

A machine is believed when its own list shows the phone as removed; there is no further proof. While the first request is still on its way, the regular read of the page can draw the Remove button again.

### 3. Level-of-abstraction fit

Simplest sound route: the function that passes a removal on. Both callers use it, so the rule stands in one place, and the page only shows the result.

### Framework generality

No difference: the server and the page are the same for claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The replacement of a browser uses the same function and needs no answer, as before. The rule for the first phone of a home reads the list of each machine directly and is unchanged. The page lists only the devices of its own machine, as before.

### 6. External surfaces

The answer to a removal, the list of devices over all machines, which now carries the state, and the Devices tab of the dashboard with its words after a removal.

### 6b. Operator-surface quality

The line after a removal says what is true. One row can carry a second sentence and the button Check again in place of Remove. No raw values or ids are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

The person who removes a lost phone can trust the word "Removed."

1. Clear visual hierarchy: the name of the device first, its state below it, one button beside it.
2. One obvious next action: Remove again, or Check again when the owner was asked.
3. Calm spacing and type: the same row and the same button style as before.
4. No internal ids or raw formatting: the sentences are plain words.
5. Polish matched across surfaces: phone and computer behave the same, with the same words as the pairing page.

The pictures show both versions with made-up devices in Chrome on 26 December 2026: the Devices tab alone, with the styles of the dashboard. They do not show a live dashboard or a physical phone, and no real device was removed. A confirmed removal says "Removed." as before, so no pair of pictures is shown for it.

The list does not show the removal yet. Phone

- Before: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-list-does-not-agree-390.png

![Before: The list does not show the removal yet. Phone](shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-list-does-not-agree-390.png)

- After: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-list-does-not-agree-390.png

![After: The list does not show the removal yet. Phone](shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-list-does-not-agree-390.png)

The list does not show the removal yet. Computer

- Before: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-list-does-not-agree-1280.png

![Before: The list does not show the removal yet. Computer](shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-list-does-not-agree-1280.png)

- After: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-list-does-not-agree-1280.png

![After: The list does not show the removal yet. Computer](shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-list-does-not-agree-1280.png)

The owner was asked to confirm the removal. Phone

- Before: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-owner-is-asked-390.png

![Before: The owner was asked to confirm the removal. Phone](shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-owner-is-asked-390.png)

- After: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-owner-is-asked-390.png

![After: The owner was asked to confirm the removal. Phone](shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-owner-is-asked-390.png)

The owner was asked to confirm the removal. Computer

- Before: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-owner-is-asked-1280.png

![Before: The owner was asked to confirm the removal. Computer](shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/before-owner-is-asked-1280.png)

- After: upgrades/side-effects/shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-owner-is-asked-1280.png

![After: The owner was asked to confirm the removal. Computer](shots/a-phone-on-another-machine-is-removed-only-when-it-confirms/after-owner-is-asked-1280.png)

### 7. Multi-machine posture

This is about agents with several machines. The machine that is asked answers for itself only. While versions are mixed, an older machine can still remove a phone it holds and is believed when its list shows that; every other answer counts as not confirmed. An agent with one machine behaves as before.

### 8. Rollback cost

Revert the commit. Nothing is stored, and machines on both versions understand each other.

### Conclusion

A removal is reported as done only when the machine that holds the phone confirms it. Tried with made-up machines and seen in Chrome at two sizes on 26 December 2026. No time was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One pass to the other machines per removal, one read after a confirmation, both with a time limit. No timer and no repeat by itself.

### Evidence pointers

tests/integration/mobile-forwarded-removal.test.ts, tests/unit/dashboard-phones.test.ts, tests/e2e/mobile-native-phones-messages-alive.test.ts. Tried with made-up machines and seen in Chrome at two sizes on 26 December 2026. No time was measured.

### Seen before

- **Searched:** every use of the function that passes a removal on, every answer a machine can give, both pages with a Remove button, the readers of the list over all machines, the tests and open changes.
- **Found:** two callers, the removal itself and the replacement of a browser; both go through the corrected function. The list over all machines did not carry the state of a phone on another machine, although its description says so.
- **Not a repeat:** the change of the pairing page corrects only what that page says. This one corrects the answer of the server and the older Devices tab.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Is one check of the other machine's list enough?** It happens right after that machine said it removed the phone, and that machine writes its list before it answers. If the list still does not agree, "not confirmed" is the safe answer, and pressing Remove again is harmless. A loop of repeated checks would only delay the answer.
- **Must a person press Check again after the owner was asked?** The page reads the list by itself every ten seconds, so a removed phone goes from the list without a tap. Check again only brings the Remove button back while the phone is still in the list. The page is not told whether the owner has decided, and does not guess.
- **Can a regular read draw Remove again while the first removal is on its way?** Yes, and the paper says so. A second press then passes nothing on a second time: the server answers "not confirmed yet", and for an approving device it replaces the first question instead of adding one.
- **Is it proven with a real device?** No, and the paper says so. Made-up machines on one computer talked to each other over real requests, and the page ran in Chrome with made-up devices. No real device is removed for a trial.

### Second-pass review

**Reviewer:** Identity and Security Levels, a separate session that did not write the code.

**Verdict:** PASS on the final code, the rule and the wording, on 26 December 2026, by reading the change and looking at the pictures at phone width. The proof is the run named in this record, not this reading.

1. The machine that holds the phone must confirm the removal, and a fresh read of its list must show the same device as removed.
2. While the owner is asked, Check again only reads.
3. A passed-on request that is answered for one machine only, and the note that one is on its way, are appropriate.
4. A second separate session, Ladder Operations, read the code as well: PASS.

After both first readings one point of the page changed, and Identity and Security Levels compared the two versions and confirmed the PASS: Check again, a new sign-in and a reload bring the Remove button back when the phone is still there.

Picture the reviewer names: after-owner-is-asked-390.png. All pictures of this record, taken and looked through by the builder or by script: before-list-does-not-agree-390.png, before-list-does-not-agree-1280.png, after-list-does-not-agree-390.png, after-list-does-not-agree-1280.png, before-owner-is-asked-390.png, before-owner-is-asked-1280.png, after-owner-is-asked-390.png, after-owner-is-asked-1280.png.

List of tests: the short list of this change may hold 60 integration files, so 33 named ones are not in it. They all ran green on the tested head, and they are named for the joined run, where they run again.

Tier 1. Runtime file: src/server/mobilePairingRoutes.ts, dashboard/phones.js. Test file: tests/integration/mobile-forwarded-removal.test.ts, tests/unit/dashboard-phones.test.ts, tests/e2e/mobile-native-phones-messages-alive.test.ts.

- **Harm removed.** When a phone was held by another machine of the same agent, its removal could be reported as done without the confirmation of that machine. Read in the code and tried with made-up machines on 26 December 2026. No real case is known. The Devices tab lists only the devices of its own machine, so a removal is passed on mostly for a browser that was replaced or from a list that has grown old.
- **Smallest change.** A passed-on removal counts only when the machine that holds the phone says so and its own list shows the phone as removed. The Devices tab reads the same before it says "Removed."
- **Left out on purpose.** Who may remove a device, pairing, how machines reach each other, the stored records and the separate pairing page, which is corrected in a change of its own.
- **Over-block and under-block.** If a machine removed the phone but its list cannot be read at that moment, the removal is reported as not confirmed although it is done. The same holds for a list with more than two hundred devices when the phone stands further down. That is the safe side, and pressing Remove again does no harm.
- **Failure.** If a machine cannot be reached or gives any other answer, the removal is not confirmed and the answer says so. A machine that has nothing to do with the phone cannot spoil a confirmed removal.
- **Does the server wait?** One read of the device list of the machine that confirmed, and one read over all machines by the page, both with the five-second limit those reads already have.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about agents with several machines. The machine that is asked answers for itself only. While versions are mixed, an older machine can still remove a phone it holds and is believed when its list shows that; every other answer counts as not confirmed. An agent with one machine behaves as before.
- **External surfaces.** The answer to a removal, the list of devices over all machines, which now carries the state, and the Devices tab of the dashboard with its words after a removal.
- **Rollback.** Revert the commit. Nothing is stored, and machines on both versions understand each other.

### Seen before

- **Searched:** every use of the function that passes a removal on, every answer a machine can give, both pages with a Remove button, the readers of the list over all machines, the tests and open changes.
- **Found:** two callers, the removal itself and the replacement of a browser; both go through the corrected function. The list over all machines did not carry the state of a phone on another machine, although its description says so.
- **Not a repeat:** the change of the pairing page corrects only what that page says. This one corrects the answer of the server and the older Devices tab.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Is one check of the other machine's list enough?** It happens right after that machine said it removed the phone, and that machine writes its list before it answers. If the list still does not agree, "not confirmed" is the safe answer, and pressing Remove again is harmless. A loop of repeated checks would only delay the answer.
- **Must a person press Check again after the owner was asked?** The page reads the list by itself every ten seconds, so a removed phone goes from the list without a tap. Check again only brings the Remove button back while the phone is still in the list. The page is not told whether the owner has decided, and does not guess.
- **Can a regular read draw Remove again while the first removal is on its way?** Yes, and the paper says so. A second press then passes nothing on a second time: the server answers "not confirmed yet", and for an approving device it replaces the first question instead of adding one.
- **Is it proven with a real device?** No, and the paper says so. Made-up machines on one computer talked to each other over real requests, and the page ran in Chrome with made-up devices. No real device is removed for a trial.

### Framework generality

No difference: the server and the page are the same for claude-code, codex-cli and gemini-cli.

## Member: Phones, browsers and computers stand apart

- Harm and count: both web pages combined the rows under one heading. A browser on a Mac and the Mac app both said Computer.
- Smallest change: use the existing browser marker and group the displayed rows by their existing kind.
- Left out: the device registry, counts, permissions and removal requests keep their existing behavior.

### Decision points

The browser marker comes first. Rows stay in server order within each group. Existing filters keep pending entries visible and revoked entries out.

### Self-action

Reading the page groups the rows locally. It initiates no change to access.

### Agent proposes, operator approves

Only the person can ask to remove a device from this page. The confirmation names its kind. The existing approval process still decides the outcome.

### Signal vs authority

The kind labels explain a row. They grant no rights. Each control keeps the original device identifier.

### Interactions

The change to how the agent verifies removal on another machine edits different lines. The two drafts combine cleanly. The browser status check and removal response logic remain intact.

### External surfaces

Both the Devices tab and the standalone pairing page display the groups. The server sends the same response. No extra request is made.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Find the device under its kind. The pairing controls stay above the list.
2. **Zero raw internals as primary content?** Each heading describes the kind in everyday language.
3. **Destructive actions de-emphasized?** Remove stays beside its row and requires confirmation.
4. **Plain language and phone width?** The browser name wraps within the row. Every Remove button measured 44 pixels high and fit at 390 and 1280 pixels.

### 6c. Delight the user (Delight the User standard)

Chromium rendered a phone, a document browser and a desktop app on both pages. The original list showed the browser as another computer. The new headings separate the two even when the server calls both computers.

- Before: upgrades/side-effects/shots/devices-by-kind/before-tab-390.png
- After: upgrades/side-effects/shots/devices-by-kind/after-tab-390.png
- Before: upgrades/side-effects/shots/devices-by-kind/before-tab-1280.png
- After: upgrades/side-effects/shots/devices-by-kind/after-tab-1280.png
- Before: upgrades/side-effects/shots/devices-by-kind/before-pair-390.png
- After: upgrades/side-effects/shots/devices-by-kind/after-pair-390.png
- Before: upgrades/side-effects/shots/devices-by-kind/before-pair-1280.png
- After: upgrades/side-effects/shots/devices-by-kind/after-pair-1280.png

### Simplest robust route

simplestRobustRoute: this is it. Use the fields both pages already receive. Avoid another endpoint or a new page.

### Team posture

Every person sees the same entries as before. Names and roles still come from the authorized response.

### Multi-machine posture

Each agent displays the list it receives. No state moves between machines.

### Rollback cost

Revert the display change and refresh. There is no stored change.

### Seen before

- **Searched:** device page history, both row builders, pairing route and dashboard tests.
- **Found:** November 18 had two headings. The November 30 rename combined them.
- **Differs:** keep the new page name, distinguish native computers and protect both headings with tests.

### Constitution check

The conformance check was run once on December 26, 2026. It checked 113 standards and found no issues.

### Second-pass review

**Reviewer:** Ladder Operations for the code and the four pictures after the change, One Decision Card for all eight pictures and the text of the papers. Neither wrote the change.

Pictures opened one by one: upgrades/side-effects/shots/devices-by-kind/before-tab-390.png, upgrades/side-effects/shots/devices-by-kind/after-tab-390.png, upgrades/side-effects/shots/devices-by-kind/before-tab-1280.png, upgrades/side-effects/shots/devices-by-kind/after-tab-1280.png, upgrades/side-effects/shots/devices-by-kind/before-pair-390.png, upgrades/side-effects/shots/devices-by-kind/after-pair-390.png, upgrades/side-effects/shots/devices-by-kind/before-pair-1280.png, upgrades/side-effects/shots/devices-by-kind/after-pair-1280.png.

In the pictures after the change the phone comes first under Phones, the browser is called Browser under Browsers, and the desktop app stays under Computers. Every Remove button is whole at both widths.

### Evidence

- Without the change, with the new cases: 43 of 47 unit cases pass and exactly the four planned ones fail. They are the pairing page with a separate native computer, the kind of a row in both row builders, and the headings of the Devices tab together with the removal of a browser.
- With the change: 55 of 55 unit cases and 34 of 34 integration cases pass, none skipped.

### Framework generality

The dashboard belongs to the server and is the same for every engine of a session (claude-code, codex-cli, gemini-cli).

## Member: One silent machine no longer hides that files have a second copy

### Three questions

1. **Harm removed, and how often:** the notice "Cannot tell whether app files have a second copy" could not close while one machine sent no list of its files. Open since 25 November 2026, reported 43 times, last on 26 December 2026. It was wrong: on that day a second machine held every file of the first.
2. **Smallest change:** one function: a file in the fresh list of one other machine counts as copied. The count stays unknown while a file is in no fresh list and a machine is silent.
3. **Left out on purpose:** no setting is switched, the two-hour limit for a fresh list stays, and copying and the other notices stay as they were.

### What is known and what is inferred

- Known: a list is up to two hours old, so a copy that was removed within that time still counts. That was so before.
- Known: a machine that sends lists but holds nothing does not help; the files it lacks stay unknown while another machine is silent.

### What changes

- `src/core/AppMediaReplicator.ts`: `singleCopy` compares the files with every fresh list instead of giving up at the first missing one. The notice names the number of files that are unclear.
- `docs/specs/mobile-native-chat-media.md` and its plain companion say the same.
- `tests/unit/app-media-replicator.test.ts`: one new case with a machine that never answers.

### 1. Over-block

None: the notice is raised in fewer cases than before, never in more.

### 2. Under-block

A silent machine whose files are all copied elsewhere is no longer mentioned by this notice. That machine being silent is the business of the machine list, not of this notice.

### 3. Level-of-abstraction fit

In the function that counts copies, which the notice and the health page both read.

### 4. Signal vs authority compliance

No permission is touched. A count and a notice, nothing is blocked.

### 4b. Judgment-point check

None: a file is in a list or it is not. Hashes are compared, nothing is estimated.

### 5. Interactions

The notices about files that exist on one machine only are raised as before when every machine has sent a fresh list. The request to the others to copy a file is unchanged.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No page and no button changes. One notice closes by itself where it could not before, and its text names the number of unclear files.

### 6c. Delight the user

The owner is no longer told that something is uncertain when it is certain.

### Self-action
none new. The hourly look at the lists exists and is unchanged.

### Simplest robust route
simplestRobustRoute: Required outcome: the notice tells the truth and closes by itself. The wider way, switching the app connection on at a machine that does not use it, is out: it would help one installation and not the next one with a silent machine. Failure prevented: a warning that nobody can end. Guard: the new case fails without the change; the existing case for an unmeasurable count stays as it was.

### 7. Multi-machine posture
machine-local BY DESIGN: This is about several machines: each one counts its own files against the lists of the others. A machine is never in its own list of others. With one machine nothing changes.

### Team posture
Who may see: unchanged, the notice goes to the owner. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the function, its tests, its design document, the notice in the store, the connection that names the other machines, open and landed changes to the same file
- **Found:** the design asked for "unknown" as soon as one list is missing; one machine never sends one because it does not use the app connection
- **Differs:** the design feared a false zero. A fresh list that names the file is proof, so no false zero comes from this.

### Constitution check

26 December 2026, 11:42 PT, one run on the draft, completed, 113 standards, SIX POINTS, one of them on this change. (1) A list entry is taken as proof of a copy although the copy may have gone since. ANSWER: right, for up to two hours, and that was so before: the count has always trusted lists of that age when every machine sent one. An entry is made from the files that machine really holds on its disk at that moment, named by their content. While a conversation still names a file, the program removes it only when the owner removes it on every machine; a damaged copy is set aside and no longer listed. What is left is a copy that breaks after its machine's last list; within two hours that list is too old to count and the state is unknown again. (2) to (6) concern fixed limits that stand elsewhere in the same design document (two hours for a list, the waits before a notice, copying speed, retry times, seven days for a pending file). ANSWER: older than this change and not touched by it; no harm from them was counted today.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code, by reading; asked what could be removed: nothing in the code. 2026-12-26.
 After this reading, two old sentences of the design document say "later line" instead of "follow-up line"; nothing else changed.
