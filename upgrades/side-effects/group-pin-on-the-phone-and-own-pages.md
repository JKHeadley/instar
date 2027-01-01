# Side-Effects Review — Group: your phone shows the PIN, and your own project pages start and come back

**Version / slug:** `group-pin-on-the-phone-and-own-pages`

**Change class:** capability — ladder: not applicable: the personal page runs at once inside the sealed frame that exists, adds no switch, and the owner can restore, reject or stop it from the page

1. **Harm, one per member:** (1) The dashboard PIN was written in a Telegram message even when the paired phone of the owner could show it. A chat message stays on every device of that chat. (2) A personal project page stayed unavailable after each change until someone opened a separate request on a phone. Taking back the page alone could also leave it reading newer data that does not fit.
2. **Smallest change:** (1) One decision, "can a paired phone show this PIN now", is asked at the four places that tell the owner the PIN, and the PIN page is turned on wherever phone pairing is on. LIVE: with the installation. (2) A checked personal page starts inside the sealed frame that exists, and its previous source and saved data are recorded together. LIVE: to be looked at after the installation, a personal page starts by itself on the computer that serves it.
3. **Left out:** (1) A way to set the PIN at the computer, other times for a message, a new PIN outside the existing occasion, and Remote Desktop. The PIN still goes to the private chat where no paired phone can show it, and for everyone while the backup connection runs. (2) Pages that other people can open, or that send or spend, ask as they do today. Where the access is unknown, nothing changes. Attachments, erasure, deletion and higher limits keep their controls.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Your phone shows the dashboard PIN, so a message no longer has to | group-pin-on-the-phone-and-own-pages.md | upgrades/side-effects/pin-on-the-phone-and-own-pages.eli16.md |
| Start personal project pages when ready and restore a page with its data | group-pin-on-the-phone-and-own-pages.md | upgrades/side-effects/pin-on-the-phone-and-own-pages.eli16.md |

`server.ts` asks for the PIN message whether a paired phone can show the PIN, and at another place it hands the personal page the check of its access. `CapabilityIndex.ts` describes both, each in its own entry. The joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both are about what only the owner may see and do, and the two files they share are changed at different places, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** The PIN message and the personal page change two files at different places and read nothing from each other.
- **Which setting removes it?** For the PIN page the existing setting mobilePairing.ownerPresence.enabled is on where phone pairing is on; a value the owner has set stays. For the personal page no setting is added.

## Side-effects questions

1. **Over-block:** Unclear counts as "cannot show", so a needless message with the PIN is possible. The server reads its settings and does not ask the phone itself. An owner whose paired phone can show the PIN, but who does not have that phone at hand, does not get the PIN by Telegram. They see it again on that phone, or use another paired phone with approval rights. A computer that is still copying the page or its data may have to wait, and one with the previous software cannot use the new controls.
2. **Under-block:** After a crash of the backup connection the PIN goes to the private chat even when a phone could show it. Erased data stays erased. The identifier of a review includes the wording of its findings, so a later change of that wording could prevent a restore.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The PIN page still asks for the Face ID of the owner on a phone with approval rights. Only the signed-in owner can restore, reject or stop a personal page; the token of an agent alone cannot. See docs/signal-vs-authority.md.
5. **Interactions:** The PIN message and the personal page change two files at different places and read nothing from each other. The PIN page on the phone keeps its check of the owner, and a page that was switched off stays off. If a saved pair cannot be read or the data has changed, the current version stays in place.
6. **External surfaces:** The private message to the owner, one line in the group and the pinned message about the dashboard; The bar outside a project page, with three new buttons.
7. **Multi-machine posture:** The computer that sends the message about the PIN decides from its own paired phones and addresses. The records of a personal page name its source and data together; a computer that still copies them waits.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the PIN goes to the private chat again. Setting mobilePairing.ownerPresence.enabled to false has the same effect and turns the PIN page off. A previous server cannot read the new records of a personal page. Keep them, bring the page to a version that fits, check its data, and only then revert the server.

## Framework generality

The messages about the PIN are written by the server and are the same for every agent program. The personal page runs in the frame of the server and is the same for every agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the six planned cases fail, and two of the test files do not load, because they test its new source file. With it all 21366 cases of the 254 named files pass, none skipped.
- Without the change exactly the eighteen planned cases fail. With it all 19401 cases of the 153 named files pass, none skipped.

## 6b. Operator-surface quality

No page for the PIN changes; the page on the phone exists already. The bar above a personal page gets three buttons.

## 6c. Delight the user

Your PIN no longer stands in a chat when your phone can show it, and your own pages are there when you open them.

The pictures come from a real browser with invented content.

A personal project page, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/personal-page-recovery/before-390.png
- After: upgrades/side-effects/shots/personal-page-recovery/after-390.png

- Before: upgrades/side-effects/shots/personal-page-recovery/before-1280.png
- After: upgrades/side-effects/shots/personal-page-recovery/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The messages about the PIN go out on the same occasions as before. The personal page is checked when a new version arrives.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Your phone shows the dashboard PIN, so a message no longer has to: 2026-12-27 #5424 "The sign-in page of the dashboard can be opened with the phone"; 2026-12-24 #5117 "The dashboard PIN is not in the group"; 2026-12-27 #5470 "Approve a card on your phone, the PIN as backup".
  - Start personal project pages when ready and restore a page with its data: Earlier landed changes: none near. Words searched: personal, erased, software, restore, pages, frame, ready, copying.
- **Differs:** The PIN page was there for some agents; now the message about the PIN uses it. The sealed frame was there; now a personal page starts in it without a request.

## Constitution check

Checked for each change by 30 December 2026 (one check for the PIN message; one check for the personal page), every run completed; every point is answered in the member's record: One completed check for the PIN message with six possible findings, each answered in the record, One completed check for the personal page with two questions, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/personal-page-recovery/before-390.png, upgrades/side-effects/shots/personal-page-recovery/after-390.png, upgrades/side-effects/shots/personal-page-recovery/before-1280.png, upgrades/side-effects/shots/personal-page-recovery/after-1280.png. Before, the bar above the page holds two buttons, Conversation and Close. After, it holds three more in front of them: Restore page and data, Reject version and Stop page; on the phone the buttons take two rows. The page itself is the same. The project in the pictures is invented.

## Member: Your phone shows the dashboard PIN, so a message no longer has to

- **Harm:** The dashboard PIN was written in a Telegram message even when the owner's paired phone could show it. A chat message stays on every device of that chat.
- **Smallest change:** One decision, "can a paired phone show this PIN now", is asked at the four places that tell the owner the PIN, and the PIN page is turned on wherever phone pairing is on.
- **Left out on purpose:** A way to set the PIN at the computer, other times for a message, a new PIN outside the existing occasion, and Remote Desktop. The PIN still goes to the private chat for owners without phone pairing, with the page switched off, or without a phone that has approval rights on an address this computer serves, and for everyone while the backup connection runs or directly after a crash during it. In these cases the server cannot tell that a phone would show the PIN, and an owner away from the computer would be locked out.

### Summary of the change

If your phone is paired with your agent, you can see your dashboard PIN in the Instar app: tap Agent at the bottom, scroll to Settings and tap Dashboard PIN. Your agent then no longer needs to send it in a message. If your phone can't show it, your agent still sends it to your private chat.

### Decision-point inventory

- One decision, "can a paired phone show this PIN now", is asked at the four places that tell the owner the PIN, and the PIN page is turned on wherever phone pairing is on.
- The page keeps its owner check. An explicit off stays off.
- The PIN still goes to the private chat for owners without phone pairing, with the page switched off, or without a phone that has approval rights on an address this computer serves, and for everyone while the backup connection runs or directly after a crash during it. In these cases the server cannot tell that a phone would show the PIN, and an owner away from the computer would be locked out.

### 1. Over-block

Unclear counts as "cannot show", so a needless PIN message is possible and a missing one is the case to avoid. Whether an address is served is read from the settings of this computer; it is not a live probe. If the phone happens to be offline, the owner opens the page once it is back; nothing about the PIN has changed.

### 2. Under-block

An unreadable phone list means the PIN is sent as before; the log line names the kind of error only. A failed or cancelled Face ID check shows nothing and sends nothing. If the store for secrets cannot be written, a new PIN goes to the settings file as before, so the PIN the owner hears about is the one that counts.

### 3. Level-of-abstraction fit

Simplest sound route: The four places share one decision and one wording in src/server/dashboardPinDelivery.ts.

### Framework generality

The change is in the server and applies to every session engine.

### 4. Signal and authority

The page keeps its owner check. An explicit off stays off. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The private chat stays the way whenever the phone is uncertain. No new recipient, no new moment for a message and no new occasion for a new PIN is added.

### 6. External surfaces

Private chat messages, one line in the group ("I sent the owner a private message about the dashboard."), the pinned dashboard message, and the instruction text of the agents.

### 7. Multi-machine posture

The computer that sends the message decides from its own paired phones and addresses.

### 8. Rollback cost

Revert. Setting mobilePairing.ownerPresence.enabled to false also turns the page off, and the PIN goes to the private chat again.

### Conclusion

The PIN leaves the chat only where a paired phone can show it. The checks cover four moments: a connection that returns, the switch back from the backup connection, a new PIN after it, and "fix dashboard". Each runs with a phone that can show the PIN and with six kinds that cannot.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added; the same messages are sent at the same moments.

### Evidence pointers

tests/e2e/mobile-owner-presence-alive.test.ts, tests/unit/dashboard-pin-delivery.test.ts, tests/unit/dashboard-pin-sentences.test.ts, tests/unit/fix-dashboard-no-pin-in-chat.test.ts, tests/unit/identity-piece3a-approver-claim.test.ts, tests/unit/mobile-owner-presence.test.ts, tests/unit/tunnel-notifier.test.ts. The checks cover four moments: a connection that returns, the switch back from the backup connection, a new PIN after it, and "fix dashboard". Each runs with a phone that can show the PIN and with six kinds that cannot.

### Seen before

Earlier changes took the PIN out of the group message and out of what a session writes in a chat. The private message to the owner still carried it, whether or not a phone could show it.

### Constitution check

One run on 30 December 2026 at 16:33 Pacific on this record, the release note and the patch of the runtime files: 113 standards, six possible findings.

1. Verify the State, Not Its Symbol: correct as a limit. The decision reads paired phones and served addresses; it does not reach out to the phone. A phone that is offline shows the page once it is back. If the phone cannot use its address for longer, for example because a private network is switched off on it, the owner has to restore that first, or turn the page off, which brings the message back. Any uncertainty the server itself can see leads to the message.
2. The Owner Needs Only a Phone, written steps: no link opens the page today, so the message names three taps in the words on the screen. A link would need a change in the app.
3. The Owner Approves Security Trade-offs: the page asks for the owner's Face ID and for a phone the owner gave approval rights; an explicit off stays off. What changes is that the PIN no longer has to stand in a chat. A reviewer for identity and security read this point.
4. Maturation Path: only the PIN page leaves the development gate, because the message can stop carrying the PIN only where the page exists. Remote Desktop stays behind its gate and its criteria.
5. Live-User-Channel Proof: not claimed. The tests use a stand-in for the private chat and for the network address.
6. Real phone and Face ID: not claimed. The signed owner check is exercised with test keys, not on a phone.

### Second-pass review

**Reviewer:** Identity and Security Levels

**Verdict:** PASS on the code. The reviewer did not write the change.

The first reading asked for four things: the tests that only fail to load are named as load failures and not as old behaviour, one failing case on an existing entry point, the whole path of a first phone with a real reveal of an invented PIN, and a plain word that the address is read from settings and not probed. All four are included.

The conditions for the release text are met: it says that the agent decides from its settings, and that the private chat stays the way when it is unsure, also while the backup connection runs.

Project Alignment read the sentences the owner sees.

Tier 1. Runtime file: src/commands/server.ts, src/core/PostUpdateMigrator.ts, src/core/dashboardPinSentenceText.ts, src/core/devGatedFeatures.ts, src/messaging/TelegramAdapter.ts, src/scaffold/templates.ts, src/server/CapabilityIndex.ts, src/server/dashboardPinDelivery.ts, src/server/mobileOwnerPresenceRoutes.ts, src/tunnel/TunnelManager.ts, src/tunnel/TunnelNotifier.ts. Test file: tests/e2e/mobile-owner-presence-alive.test.ts, tests/unit/dashboard-pin-delivery.test.ts, tests/unit/dashboard-pin-sentences.test.ts, tests/unit/fix-dashboard-no-pin-in-chat.test.ts, tests/unit/identity-piece3a-approver-claim.test.ts, tests/unit/mobile-owner-presence.test.ts, tests/unit/tunnel-notifier.test.ts.

- **Harm removed.** The dashboard PIN was written in a Telegram message even when the owner's paired phone could show it. A chat message stays on every device of that chat.
- **Smallest change.** One decision, "can a paired phone show this PIN now", is asked at the four places that tell the owner the PIN, and the PIN page is turned on wherever phone pairing is on.
- **Left out on purpose.** A way to set the PIN at the computer, other times for a message, a new PIN outside the existing occasion, and Remote Desktop. The PIN still goes to the private chat for owners without phone pairing, with the page switched off, or without a phone that has approval rights on an address this computer serves, and for everyone while the backup connection runs or directly after a crash during it. In these cases the server cannot tell that a phone would show the PIN, and an owner away from the computer would be locked out.
- **Over-block and under-block.** Unclear counts as "cannot show", so a needless PIN message is possible and a missing one is the case to avoid. Whether an address is served is read from the settings of this computer; it is not a live probe. If the phone happens to be offline, the owner opens the page once it is back; nothing about the PIN has changed.
- **Failure.** An unreadable phone list means the PIN is sent as before; the log line names the kind of error only. A failed or cancelled Face ID check shows nothing and sends nothing. If the store for secrets cannot be written, a new PIN goes to the settings file as before, so the PIN the owner hears about is the one that counts.
- **Does the server wait?** No. The decision reads what the server already holds.
- **Layer and authority.** The page keeps its owner check. An explicit off stays off. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that sends the message decides from its own paired phones and addresses.
- **External surfaces.** Private chat messages, one line in the group ("I sent the owner a private message about the dashboard."), the pinned dashboard message, and the instruction text of the agents.
- **Rollback.** Revert. Setting mobilePairing.ownerPresence.enabled to false also turns the page off, and the PIN goes to the private chat again.
- LIVE: on with the installation

### Seen before

Earlier changes took the PIN out of the group message and out of what a session writes in a chat. The private message to the owner still carried it, whether or not a phone could show it.

### Constitution check

One run on 30 December 2026 at 16:33 Pacific on this record, the release note and the patch of the runtime files: 113 standards, six possible findings.

1. Verify the State, Not Its Symbol: correct as a limit. The decision reads paired phones and served addresses; it does not reach out to the phone. A phone that is offline shows the page once it is back. If the phone cannot use its address for longer, for example because a private network is switched off on it, the owner has to restore that first, or turn the page off, which brings the message back. Any uncertainty the server itself can see leads to the message.
2. The Owner Needs Only a Phone, written steps: no link opens the page today, so the message names three taps in the words on the screen. A link would need a change in the app.
3. The Owner Approves Security Trade-offs: the page asks for the owner's Face ID and for a phone the owner gave approval rights; an explicit off stays off. What changes is that the PIN no longer has to stand in a chat. A reviewer for identity and security read this point.
4. Maturation Path: only the PIN page leaves the development gate, because the message can stop carrying the PIN only where the page exists. Remote Desktop stays behind its gate and its criteria.
5. Live-User-Channel Proof: not claimed. The tests use a stand-in for the private chat and for the network address.
6. Real phone and Face ID: not claimed. The signed owner check is exercised with test keys, not on a phone.

### Framework generality

The change is in the server and applies to every session engine.

## Member: Start personal project pages when ready and restore a page with its data

- **Harm:** A personal project page stayed unavailable after each change until someone opened a separate request on a phone. Reverting the page alone could also leave it reading newer, incompatible data.
- **Smallest change:** Start a checked personal page inside the existing sealed frame and record its previous source and saved data together.
- **Left out on purpose:** Pages that other people can open, or that send or spend, ask as they do today. This change does not decide whether they should. Unknown access also keeps the existing behavior. Attachment, erasure, deletion and higher limits keep their existing controls. A computer still copying the page or its data may have to wait. A computer running the previous software cannot use the new controls. Erased data stays erased. The review identifier includes the wording of findings. Changing that wording without a compatibility update could prevent a restore.

### Summary of the change

Checked personal project pages start as soon as they are ready. Use Restore page and data to go back to the previous version with its saved work.

### Decision-point inventory

- Start a checked personal page inside the existing sealed frame and record its previous source and saved data together.
- The wrapper uses the signed-in owner session or paired owner device. The page receives only its own short-lived data and summary key. An agent token alone cannot restore a page.
- If a saved pair cannot be read or the data has changed, the restore leaves the current version in place and explains what happened.

### 1. Over-block

A computer still copying the page or its data may have to wait. A computer running the previous software cannot use the new controls. Erased data stays erased. The review identifier includes the wording of findings. Changing that wording without a compatibility update could prevent a restore.

### 2. Under-block

Current version and activation must match even if a previously opened tab displays identical code.

### 3. Level-of-abstraction fit

Simplest sound route: The wrapper uses the signed-in owner session or paired owner device. The page receives only its own short-lived data and summary key. An agent token alone cannot restore a page.

### Framework generality

Start a checked personal page inside the existing sealed frame and record its previous source and saved data together. Restore appends one data revision selecting the earlier source and the reverse pair. Missing material leaves both unchanged.

### 4. Signal and authority

The wrapper uses the signed-in owner session or paired owner device. The page receives only its own short-lived data and summary key. An agent token alone cannot restore a page. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The designer checks the security assessment in the report. The server checks its reference and the convergence field. The agent can change a flagged version or resubmit with a reason tied to this app, source and findings. The reason stays in the sealed note.

### 5. Interactions

Pages that other people can open, or that send or spend, ask as they do today. This change does not decide whether they should. Unknown access also keeps the existing behavior. Attachment, erasure, deletion and higher limits keep their existing controls.

### 6. External surfaces

The project page shows Restore page and data, Reject version and Stop page in the bar outside the app.

### 6b. Operator-surface quality

The page controls stay in the bar outside the sandbox. Restore page and data brings back a matching pair. Reject version blocks the code. Stop page turns the page off.

### 6c. Delight the user

A reader can return to the previous page without leaving the project. On a narrow screen the controls can wrap onto another line. The project name and the warning about information typed into the page remain above the frame.

All four pictures were opened by the reviewer on December 30, 2026. Restore page and data, Reject version and Stop page fit beside Conversation and Close at 1280 pixels. At 390 pixels the controls wrap across two rows. The disclosure and all three planting rows stay readable. The browser used the original wrapper at aeb3a870 and the changed wrapper at a3d2989d with invented responses. These views show layout only.

Before: upgrades/side-effects/shots/personal-page-recovery/before-390.png

After: upgrades/side-effects/shots/personal-page-recovery/after-390.png

Before: upgrades/side-effects/shots/personal-page-recovery/before-1280.png

After: upgrades/side-effects/shots/personal-page-recovery/after-1280.png

### 7. Multi-machine posture

A personal source revision stores the preceding source and data references. Restore appends a data revision that selects the earlier source and preserves the reverse pair.

### 8. Rollback cost

Keep the immutable records. A previous server cannot interpret the new activation or restore records. Return the page to a compatible version and verify its data before reverting the server.

### Conclusion

The project page shows Restore page and data, Reject version and Stop page in the bar outside the app. The cases exercise initial activation, a pending request across a restart, repeated saves, consecutive rejections, erased and unavailable keys, a stale tab and a restore followed by its reversal.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A pending request retires with its exact generation. A different request remains independent.

### Evidence pointers

tests/unit/ProjectAppCustomSource.test.ts, tests/integration/project-app-custom-routes.test.ts, tests/e2e/project-apps-custom-alive.test.ts. The cases exercise initial activation, a pending request across a restart, repeated saves, consecutive rejections, erased and unavailable keys, a stale tab and a restore followed by its reversal.

### Seen before

A personal project page stayed unavailable after each change until someone opened a separate request on a phone. Reverting the page alone could also leave it reading newer, incompatible data.

### Constitution check

On December 30, 2026 at 17:29 Pacific, the completed run of the constitution check covered 113 standards and raised two questions. Both are addressed in the side-effects document.

The first question concerns pages that share information, send messages or spend money. The current frame only exposes the project’s data and summary. This change removes a step for personal pages within that frame. It creates no new decision about a shared page, a send or a purchase. Existing paths outside that scope remain unchanged.

The second question concerns the simplest robust route. When the lease holder receives a checked personal source, it appends that source with references to the preceding page and data. The existing reader then serves the complete version. Restoring appends one data revision that selects the earlier source and retains the reverse pair. There is no separate mutable pointer or second write to coordinate. A stale selection, unavailable data or an unreadable page leaves the pair unchanged. An explicit erasure keeps the page available with its data cleared.

The agent reads a finding before resubmitting. It can revise the page or give a reason for accepting the exact project, source and findings. The reason stays in the sealed note. A change to the source requires a new review. A direct sending capability remains outside the personal path.

### Second-pass review

**Reviewer:** Identity and Security Levels

**Verdict:** Code review passed on December 30, 2026. The test-only commit 93400236 and the full change a3d2989d have identical tests. The intermediate commit 6ff032fd covers automatic activation alone.

The reviewer checked repeated saves, consecutive rejections, recovering displaced data, intentional erasure and the distinction between an absent key and a revoked one. The reviewer also checked the sealed reason for a finding and its use during recovery. The review covered source and static checks. The reviewer compared 6cf688ee with a3d2989d. Only the sandbox design document changed.

All four pictures were opened by the reviewer on December 30, 2026. Restore page and data, Reject version and Stop page fit beside Conversation and Close at 1280 pixels. At 390 pixels the controls wrap across two rows. The disclosure and all three planting rows stay readable. The browser used the original wrapper at aeb3a870 and the changed wrapper at a3d2989d with invented responses. These views show layout only.

Before: upgrades/side-effects/shots/personal-page-recovery/before-390.png

After: upgrades/side-effects/shots/personal-page-recovery/after-390.png

Before: upgrades/side-effects/shots/personal-page-recovery/before-1280.png

After: upgrades/side-effects/shots/personal-page-recovery/after-1280.png

Tier 1. Runtime file: src/server/ProjectAppCustomSource.ts, src/server/projectAppCustomRoutes.ts, src/core/ProjectAppBlobStore.ts, src/core/ProjectAppCustomFold.ts, src/server/projectAppSandboxRoutes.ts, src/server/ProjectAppSandbox.ts, src/server/routes.ts, src/commands/server.ts, dashboard/project-app/wrapper.js. Test file: tests/unit/ProjectAppCustomSource.test.ts, tests/integration/project-app-custom-routes.test.ts, tests/e2e/project-apps-custom-alive.test.ts.

- **Harm removed.** A personal project page stayed unavailable after each change until someone opened a separate request on a phone. Reverting the page alone could also leave it reading newer, incompatible data.
- **Smallest change.** Start a checked personal page inside the existing sealed frame and record its previous source and saved data together.
- **Left out on purpose.** Pages that other people can open, or that send or spend, ask as they do today. This change does not decide whether they should. Unknown access also keeps the existing behavior. Attachment, erasure, deletion and higher limits keep their existing controls. A computer still copying the page or its data may have to wait. A computer running the previous software cannot use the new controls. Erased data stays erased. The review identifier includes the wording of findings. Changing that wording without a compatibility update could prevent a restore.
- **Over-block and under-block.** A computer still copying the page or its data may have to wait. A computer running the previous software cannot use the new controls. Erased data stays erased. The review identifier includes the wording of findings. Changing that wording without a compatibility update could prevent a restore.
- **Failure.** If a saved pair cannot be read or the data has changed, the restore leaves the current version in place and explains what happened.
- **Does the server wait?** If a version check finds a concern, the agent reviews it while the existing page stays available.
- **Layer and authority.** The wrapper uses the signed-in owner session or paired owner device. The page receives only its own short-lived data and summary key. An agent token alone cannot restore a page. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A personal source revision stores the preceding source and data references. Restore appends a data revision that selects the earlier source and preserves the reverse pair.
- **External surfaces.** The project page shows Restore page and data, Reject version and Stop page in the bar outside the app.
- **Rollback.** Keep the immutable records. A previous server cannot interpret the new activation or restore records. Return the page to a compatible version and verify its data before reverting the server.
- LIVE: To be looked at after the installation: a personal page starts by itself on the computer that serves it

### Seen before

A personal project page stayed unavailable after each change until someone opened a separate request on a phone. Reverting the page alone could also leave it reading newer, incompatible data.

### Constitution check

On December 30, 2026 at 17:29 Pacific, the completed run of the constitution check covered 113 standards and raised two questions. Both are addressed in the side-effects document.

The first question concerns pages that share information, send messages or spend money. The current frame only exposes the project’s data and summary. This change removes a step for personal pages within that frame. It creates no new decision about a shared page, a send or a purchase. Existing paths outside that scope remain unchanged.

The second question concerns the simplest robust route. When the lease holder receives a checked personal source, it appends that source with references to the preceding page and data. The existing reader then serves the complete version. Restoring appends one data revision that selects the earlier source and retains the reverse pair. There is no separate mutable pointer or second write to coordinate. A stale selection, unavailable data or an unreadable page leaves the pair unchanged. An explicit erasure keeps the page available with its data cleared.

The agent reads a finding before resubmitting. It can revise the page or give a reason for accepting the exact project, source and findings. The reason stays in the sealed note. A change to the source requires a new review. A direct sending capability remains outside the personal path.

### Framework generality

Start a checked personal page inside the existing sealed frame and record its previous source and saved data together. Restore appends one data revision selecting the earlier source and the reverse pair. Missing material leaves both unchanged.
