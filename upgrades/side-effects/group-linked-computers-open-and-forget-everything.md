# Side-Effects Review — Group: a linked computer opens the whole dashboard, and Forget ends all of it

**Version / slug:** `group-linked-computers-open-and-forget-everything`

**Change class:** capability — ladder: not applicable: one path of an existing sign-in, with no decision that a model makes

1. **Harm, one per member:** (1) A computer the owner has just linked with the phone stops at the PIN as soon as anything but a document is opened. Seen on 26 December 2026 on the sign-in page. Two faults were found on the way: the old secrets page said that no request is waiting when it could not read the list, and a terminal on a page with a session of its own did not connect again after a restart of the agent. (2) After Forget on the phone the dashboard of that computer closes at once, but the browser that was set up there for conversations kept its own key. Measured on 26 December 2026 with a real browser and a throwaway agent: with the key alone it read, searched, began and sent conversations.
2. **Smallest change:** (1) The dashboard session that exists already is given to a computer whose approval stands, instead of only after a PIN. The request appears in the list the phone already shows, and the yes is the one it already gives for a new device. (2) One field in the record of such a browser names the computer and the approval it was set up under. The question whether that approval stands exists for the dashboard session; it is now asked for the browser too.
3. **Left out:** (1) One tap on the phone for documents and dashboard together, which needs a new version of the app. A computer of a member or guest gets nothing new. (2) A browser set up after the PIN names no computer. It is never matched by name or address and is removed under People, Phones, as today.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Passwords, keys, the PIN and pairings keep the PIN | group-linked-computers-open-and-forget-everything.md | upgrades/side-effects/linked-computers-open-and-forget-everything.eli16.md |
| A browser set up after the PIN is still removed on its own | group-linked-computers-open-and-forget-everything.md | upgrades/side-effects/linked-computers-open-and-forget-everything.eli16.md |

The second member stands on the first and changes some of its files further. Both stand in one commit, and the second is never without the first. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** the first opens the dashboard on a linked computer, the second makes Forget end everything that was opened there, and the second completes the first: it is built on its code. One test run serves both. The second can be undone alone, the first only together with it.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** the second member reads the approval that the first one writes, and only asks whether it still stands.
- **Which setting removes it?** Switching linked computers off closes what they opened, as before; a revert removes the rest.

## Side-effects questions

1. **Over-block:** A new PIN ends the approval, so the computer asks once more. A page of another machine asks for itself. A new PIN also ends the browsers set up under the approval before it.
2. **Under-block:** Whoever sits at the linked and unlocked computer sees what the owner sees, as with the PIN before. The key on both screens is compared by eye. A browser without a computer in its record is not ended by Forget; the texts say where it is removed. A message the agent accepted before Forget stays.
3. **Level of abstraction:** each change stands in the one place that decides the matter.
4. **Signal vs authority:** the owner approves on the phone with the key that only Face ID opens. No agent, no shared token and no other computer can give or lengthen an approval, and no page can write the computer into a record. The second member only takes access away. See docs/signal-vs-authority.md.
5. **Interactions:** the second member asks the question of the first in more places and changes none of its answers. A browser that signed in with the PIN works as before. Linking a computer for documents is unchanged. Setting up a browser after the PIN is unchanged, and so is the removal of a single browser.
6. **External surfaces:** The sign-in page shows one button above the PIN on a linked computer, and the page about passwords and keys asks for the PIN with one button; The page on which a browser is set up for conversations says in fewer words what to do on the phone.
7. **Multi-machine posture:** an approval names the machine it was given on and counts only there. The end of a browser set up for conversations is written to the shared key record, so the other machines refuse its key as soon as the row arrives.
8. **Rollback cost:** revert the commit. The PIN box is back, and the two extra fields in the device records are ignored by older code. Browsers set up for conversations then stand on their own again and are removed under People, Phones.

## Framework generality

The dashboard and its sign-in are the same for claude-code, codex-cli and gemini-cli; neither change looks at which one runs.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The dashboard: without the change 60 of 74 cases of the five test files pass and exactly fourteen fail; with it, joined with main, all 22088 cases of the 359 named files pass (20773 unit, 1065 integration, 250 end to end), and thirteen more are switched off in main itself.
- The conversations: without the change 94 of 98 cases of the two test files pass and exactly four fail; with it, joined with main, all 22003 cases of the 366 named files pass (20744 unit, 980 integration, 279 end to end), and three more are switched off in main itself.

## 6b. Operator-surface quality

Agent proposes, operator approves: the computer asks and the owner approves on the phone; no page approves anything. The sign-in page of a linked computer has one button above the PIN, and then says what is asked, until which day, what to do on the phone and which key must match. The page for conversations says in fewer words what to do on the phone. No number of a record, no route and no name of a setting is shown.

## 6c. Delight the user

The person presses one button, sees the same key twice, taps once and is recognised by the face. The dashboard opens and is still open tomorrow. One tap on Forget ends all of it.

The pictures come from a real browser with an invented agent, address and key and a stand-in for the phone.

The sign-in page of a linked computer:

Before: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-sign-in-1280.png
After: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-sign-in-1280.png

The sign-in page. Narrow window:

Before: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-sign-in-390.png
After: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-sign-in-390.png

While the phone is asked. Narrow window:

Before: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-asked-390.png
After: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-asked-390.png

Passwords and keys ask for the PIN. Narrow window:

Before: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-pin-390.png
After: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-pin-390.png

After Forget on the phone. Narrow window:

Before: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-forgotten-390.png
After: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-forgotten-390.png

Setting up conversations, waiting for the phone. Narrow window:

Before: upgrades/side-effects/shots/forget-ends-the-conversations-too/before-asked-390.png
After: upgrades/side-effects/shots/forget-ends-the-conversations-too/after-asked-390.png

Setting up conversations, waiting for the phone:

Before: upgrades/side-effects/shots/forget-ends-the-conversations-too/before-asked-1280.png
After: upgrades/side-effects/shots/forget-ends-the-conversations-too/after-asked-1280.png

Conversations, right after the yes. Narrow window:

Before: upgrades/side-effects/shots/forget-ends-the-conversations-too/before-done-390.png
After: upgrades/side-effects/shots/forget-ends-the-conversations-too/after-done-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Requests end after ten minutes and sessions are swept each minute, as the existing ones. One look a minute ends the browsers whose approval is over; an end that could not be written is tried once per look and stops with the first success.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each change stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 December 2026 (one run each), every run completed; every point is answered in the member's record: four points for the dashboard, all answered in the text, five points for the conversations, all answered in the text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the pages), each one opened:** upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-sign-in-1280.png, upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-sign-in-1280.png, upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-sign-in-390.png, upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-sign-in-390.png, upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-asked-390.png, upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-asked-390.png, upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-pin-390.png, upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-pin-390.png, upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-forgotten-390.png, upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-forgotten-390.png, upgrades/side-effects/shots/forget-ends-the-conversations-too/before-asked-390.png, upgrades/side-effects/shots/forget-ends-the-conversations-too/after-asked-390.png, upgrades/side-effects/shots/forget-ends-the-conversations-too/before-asked-1280.png, upgrades/side-effects/shots/forget-ends-the-conversations-too/after-asked-1280.png, upgrades/side-effects/shots/forget-ends-the-conversations-too/before-done-390.png, upgrades/side-effects/shots/forget-ends-the-conversations-too/after-done-390.png. The sign-in page before shows the PIN box only, and the four narrow pictures of it before are the same picture for that reason. After: one button above the PIN; the same page while the phone is asked, with the day, the key and the PIN one press away; the PIN question for passwords; and the page that says the computer is no longer linked. On the page for conversations the text got shorter and the key stands under it, and the message about saved messages after the yes is gone.

## Agent proposes, operator approves

1. **Does the operator approve a pre-filled request rather than construct one?** Yes. The computer asks; the phone shows the finished request with the day and the key, and the owner taps Approve and confirms with Face ID.
2. **Is the authority text authored by the server from structured data?** Yes. The server writes the request from the link, its end and the key of the computer.

## Member: A computer linked with the phone opens the whole dashboard after one yes with Face ID

- **Harm:** a computer the owner has just linked with the phone stops at the PIN as soon as anything but a document is opened. Seen on 26 December 2026 on the sign-in page: the page knows nothing of the link and offers only the PIN box. Two faults were found on the way. The old secrets page said that no request is waiting when it could not read the list. A terminal on a page with a session of its own did not connect again after a restart of the agent.
- **Smallest change:** the dashboard session that exists since the scoped sign-in is given to a computer whose approval stands, instead of only after a PIN. No new kind of sign-in and no second list of approvals are added: the request appears in the list the phone already shows, and the yes is the one the phone already gives for a new device.
- **Left out on purpose:** one tap on the phone for both, documents and dashboard: that needs a new version of the app. Passwords, keys, the PIN and pairings keep their own proof. A member’s or guest’s computer gets nothing new.

### Summary of the change

linkedDashboard.ts takes three signed calls from the computer: ask, look, and open a session. mobilePairingApproval.ts shows the request in the phone’s list and judges the yes with the existing proof. MobileDeviceKeys.ts stores the approval with the computer. DashboardSessionStore.ts binds a session to it and asks at every use. AgentServer.ts has one function that says whether a dashboard session counts, for routes, streams and sockets. About ten routes that compared the shared token themselves take a dashboard session for reading through one shared function. middleware.ts adds changes to pairings and the phone’s secrets page to what needs the PIN again.

### Decision-point inventory

Who may open: the computer whose key, address, machine and end the owner approved. How long: until the link ends, at most 30 days. What it may do: read everything the owner reads; change what a dashboard session may change today; never passwords, keys, the PIN, pairings or credentials without the PIN.

### 1. Over-block

A new PIN ends the approval, so the computer asks once more. On an agent with the conversation hierarchy the first sign-in with the PIN can do the same once. A page of another machine asks for itself.

### 2. Under-block

Whoever sits at the linked and unlocked computer sees what the owner sees, as with the PIN before. The key shown on both screens is compared by eye.

### 3. Level-of-abstraction fit

Simplest sound route: the existing dashboard session, the existing list of devices waiting for the phone, and the existing proof with Face ID.

### Framework generality

A computer that the owner has linked with the phone opens documents only, and asks for the PIN for everything else. One more yes with Face ID now opens the whole dashboard there.

### 4. Signal and authority

Agent proposes, operator approves: the computer asks, the owner approves on the phone with the key that only Face ID opens. No agent, no shared token and no other computer can give or lengthen this approval. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A browser that signed in with the PIN works as before, with the setting for own sessions off or on. With that setting on, the pages that compared the shared token themselves now open for it too, for reading. Linking a computer for documents is unchanged. mobileOpsRoutes.ts stands as in main; the rule for the owner’s page is in mobileCapacityRoutes.ts for both.

### 6. External surfaces

The sign-in page of the dashboard shows one button above the PIN on a linked computer. While the phone is asked it shows the key, the end and what to do, with the PIN one press away. The page about passwords and keys asks for the PIN with one button.

### 6b. Operator-surface quality

The sign-in page of a linked computer has one button above the PIN. After pressing it the page says what is asked, until which day, what to do on the phone and which key must match. No number of a record, no route and no name of a setting is on it. Agent proposes, operator approves: the owner approves on the phone; the page approves nothing.

### 6c. Delight the user

The person presses one button, sees the same key twice, taps once and is recognised by the face. The dashboard opens without another word, and it is still open tomorrow. The pictures show the sign-in page at 390 and 1280 pixels before and after, and the page about passwords, with an invented address and an invented key.

1. Clear visual hierarchy: the phone first, the PIN as the other way.
2. One obvious next action: press the button, then look at the phone.
3. Calm spacing and type: the sign-in card as it was, with one button more.
4. No internal ids or raw formatting: a day, a key both screens show, and plain sentences.
5. On a phone everything stands in one column and nothing runs out of the page.

The sign-in page of a linked computer

- Before: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-sign-in-1280.png

![Before: The sign-in page of a linked computer](shots/whole-dashboard-on-a-linked-computer/before-sign-in-1280.png)

- After: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-sign-in-1280.png

![After: The sign-in page of a linked computer](shots/whole-dashboard-on-a-linked-computer/after-sign-in-1280.png)

The sign-in page of a linked computer. Narrow window

- Before: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-sign-in-390.png

![Before: The sign-in page of a linked computer. Narrow window](shots/whole-dashboard-on-a-linked-computer/before-sign-in-390.png)

- After: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-sign-in-390.png

![After: The sign-in page of a linked computer. Narrow window](shots/whole-dashboard-on-a-linked-computer/after-sign-in-390.png)

While the phone is asked. Narrow window

- Before: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-asked-390.png

![Before: While the phone is asked. Narrow window](shots/whole-dashboard-on-a-linked-computer/before-asked-390.png)

- After: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-asked-390.png

![After: While the phone is asked. Narrow window](shots/whole-dashboard-on-a-linked-computer/after-asked-390.png)

Passwords and keys ask for the PIN. Narrow window

- Before: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-pin-390.png

![Before: Passwords and keys ask for the PIN. Narrow window](shots/whole-dashboard-on-a-linked-computer/before-pin-390.png)

- After: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-pin-390.png

![After: Passwords and keys ask for the PIN. Narrow window](shots/whole-dashboard-on-a-linked-computer/after-pin-390.png)

After Forget on the phone. Narrow window

- Before: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/before-forgotten-390.png

![Before: After Forget on the phone. Narrow window](shots/whole-dashboard-on-a-linked-computer/before-forgotten-390.png)

- After: upgrades/side-effects/shots/whole-dashboard-on-a-linked-computer/after-forgotten-390.png

![After: After Forget on the phone. Narrow window](shots/whole-dashboard-on-a-linked-computer/after-forgotten-390.png)

### 7. Multi-machine posture

The approval names the machine it was given on and counts only there. Nothing about it travels to other machines.

### 8. Rollback cost

Reverting the commit brings the PIN box back. The approval in a device record is one extra field that older code ignores.

### Conclusion

One yes on the phone opens the dashboard on a computer the owner already linked. After the installation an owner’s phone in a simulator approves a real browser on a throwaway agent; every page of the dashboard is opened once, the agent is restarted with the page open, and Forget ends it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The approval ends with the link. Requests end after ten minutes. Sessions live in memory only and are swept each minute.

### Evidence pointers

tests/e2e/documents-link-boundaries.test.ts, tests/integration/documents-link.test.ts, tests/unit/linked-dashboard-page.test.ts, tests/unit/console-secrets.test.ts, tests/unit/dashboard-sessionMachineBadge.test.ts. After the installation an owner’s phone in a simulator approves a real browser on a throwaway agent; every page of the dashboard is opened once, the agent is restarted with the page open, and Forget ends it.

### Seen before

- **Tried by hand before the counted runs:** all 65 cases of the five test files, each in its own process.
- **In a real browser on a throwaway agent:** every page of the console and of the old dashboard once with the PIN and once with the link. Only the two pages about passwords differ: they ask for the PIN. Also a restart with the page and a terminal open, a second tab, and Forget.
- **Limit:** Face ID happens on the phone. The server checks the signature of the key that only Face ID opens.
- **Limit:** an approval counts on one machine. The dashboard of another machine of the same agent asks once for itself.
- **Conversations ask once more:** to read and send conversations the browser needs its own signing key, with this sign-in as with the PIN. The page offers it, the phone confirms it with one more Face ID, and no PIN is needed. That key is a device of its own in the list of phones: forgetting the computer closes the dashboard, and the browser's key is removed in that list.
- **A new PIN:** every change of the PIN through Instar publishes a new generation, and the approval is bound to it. The old PIN set again is a new generation too, so nothing comes back.
- **Limit:** a PIN edited in the settings file by hand publishes no generation. It ends the approval while it stands there; the old value written back by hand can bring the approval back.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named four points; all are answered here.

- **Thirty days and ten minutes.** The approval has no length of its own: it ends with the link, and the owner chose the end of the link on the phone, where the button says "Link for 30 days". A longer one is not refused here; the link would have to be longer first. Ten minutes is the time the same phone list already gives a computer that waits for approval. A late tap loses nothing: the page says that the time is over and offers the button again.
- **A capability without a ladder.** No model decides anything here, so there is no quality to raise step by step. The change is on with the installation. Each approval, each unreadable list and each decline is recorded, and the walk after the installation is named above with its steps.
- **Phone and face.** The way in is one button, one tap and the face. The key on both screens is the comparison the owner already knows from linking; the server checks the full key, so a wrong key is refused also when nobody looks. The PIN remains only for passwords, keys and pairings, as before this change. That Face ID really happened is checked by the key only it opens; the walk uses a simulator, and that is said as a limit.
- **The old PIN set again.** The first text of this record was unclear and is corrected. A change through Instar publishes a new generation each time, and a case sets a new PIN and then the old one again: the approval stays ended. Only a settings file edited by hand, there and back, escapes this. Whoever can edit that file can already read the shared token beside it, so nothing is opened that was closed.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 26 December 2026, head 5ce4d7b79968a42e4ddfea4d45aea4aab9897ed9

- The second reader, echo-identity-and-security-levels, gives CODE PASS too, after a first reading with corrections.
- Both readers found the same fault first: the PIN on the page about passwords went through the ordinary sign-in, stored the shared token in the browser, and that sign-in outlived Forget. The page now asks for a short proof beside the session, and a case shows that the proof is worth nothing after Forget.
- The tests first accepted any answer except a refusal. They now name the answer each page must give and compare it with the PIN sign-in.
- A used session that comes back ends the whole family, also with the setting for own sessions off. An old PIN set again brings no approval back. Key, address, machine and the switch are checked at every use.
- Cost, measured on 26 December 2026 with 20 requests each: 0.56 ms with the PIN sign-in, 0.82 ms with the linked one; with the PIN in the vault 0.43 and 0.97 ms.
- The first counted run found four red cases: two that read a fixed stretch of the page source, one that counted two openings after a sign-in, and the list of screens without the new page file. The message moved into a function of its own, the list is complete, and the case now asks for one opening that every way in uses. Both readers read that difference and carried their verdict over.
- **Pictures reviewed (c1-dashlink):** after-asked-390.png, after-forgotten-390.png, after-pin-390.png, after-sign-in-1280.png, after-sign-in-390.png, before-asked-390.png, before-forgotten-390.png, before-pin-390.png, before-sign-in-1280.png, before-sign-in-390.png

Tier 1. Runtime file: src/server/linkedDashboard.ts, src/server/DashboardSessionStore.ts, src/server/AgentServer.ts, src/server/middleware.ts, src/server/mobilePairingApproval.ts, src/server/mobilePairingRoutes.ts, src/server/mobileCapacityRoutes.ts, src/server/mobileOpsRoutes.ts, src/server/workProjectsRoutes.ts, src/server/routes.ts, src/core/MobileDeviceKeys.ts, src/data/awareness/instar-documents.md, dashboard/console/linked-dashboard.js, dashboard/console/console.js, dashboard/console/secrets.js, dashboard/console/sessions.js, dashboard/console/schedule.js, dashboard/index.html, dashboard/maturation/app.js, dashboard/docs/doc-page.js, dashboard/docs/doc-page-model.js, docs/design/screens.json. Test file: tests/e2e/documents-link-boundaries.test.ts, tests/integration/documents-link.test.ts, tests/unit/linked-dashboard-page.test.ts, tests/unit/console-secrets.test.ts, tests/unit/dashboard-sessionMachineBadge.test.ts.

- **Harm removed.** A computer the owner has just linked with the phone stops at the PIN as soon as anything but a document is opened. Seen on 26 December 2026 on the sign-in page: the page knows nothing of the link and offers only the PIN box. Two faults were found on the way. The old secrets page said that no request is waiting when it could not read the list. A terminal on a page with a session of its own did not connect again after a restart of the agent.
- **Smallest change.** The dashboard session that exists since the scoped sign-in is given to a computer whose approval stands, instead of only after a PIN. No new kind of sign-in and no second list of approvals are added: the request appears in the list the phone already shows, and the yes is the one the phone already gives for a new device.
- **Left out on purpose.** One tap on the phone for both, documents and dashboard: that needs a new version of the app. Passwords, keys, the PIN and pairings keep their own proof. A member’s or guest’s computer gets nothing new.
- **Over-block and under-block.** Over-block and under-block: which computer may open the dashboard.
- **Failure.** If the list of devices or the PIN cannot be read, every use is refused with “try again” and nothing ends. If the approval, the link or the phone is gone, the next use is refused, open streams close, and the sign-in page says why.
- **Does the server wait?** The computer waits only for the owner’s tap. The request is good for ten minutes, the page looks every three seconds, and the PIN stays the other way in at any moment.
- **Layer and authority.** Agent proposes, operator approves: the computer asks, the owner approves on the phone with the key that only Face ID opens. No agent, no shared token and no other computer can give or lengthen this approval. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The approval names the machine it was given on and counts only there. Nothing about it travels to other machines.
- **External surfaces.** The sign-in page of the dashboard shows one button above the PIN on a linked computer. While the phone is asked it shows the key, the end and what to do, with the PIN one press away. The page about passwords and keys asks for the PIN with one button.
- **Rollback.** Reverting the commit brings the PIN box back. The approval in a device record is one extra field that older code ignores.
- LIVE: on with the installation

### Seen before

- **Tried by hand before the counted runs:** all 65 cases of the five test files, each in its own process.
- **In a real browser on a throwaway agent:** every page of the console and of the old dashboard once with the PIN and once with the link. Only the two pages about passwords differ: they ask for the PIN. Also a restart with the page and a terminal open, a second tab, and Forget.
- **Limit:** Face ID happens on the phone. The server checks the signature of the key that only Face ID opens.
- **Limit:** an approval counts on one machine. The dashboard of another machine of the same agent asks once for itself.
- **Conversations ask once more:** to read and send conversations the browser needs its own signing key, with this sign-in as with the PIN. The page offers it, the phone confirms it with one more Face ID, and no PIN is needed. That key is a device of its own in the list of phones: forgetting the computer closes the dashboard, and the browser's key is removed in that list.
- **A new PIN:** every change of the PIN through Instar publishes a new generation, and the approval is bound to it. The old PIN set again is a new generation too, so nothing comes back.
- **Limit:** a PIN edited in the settings file by hand publishes no generation. It ends the approval while it stands there; the old value written back by hand can bring the approval back.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named four points; all are answered here.

- **Thirty days and ten minutes.** The approval has no length of its own: it ends with the link, and the owner chose the end of the link on the phone, where the button says "Link for 30 days". A longer one is not refused here; the link would have to be longer first. Ten minutes is the time the same phone list already gives a computer that waits for approval. A late tap loses nothing: the page says that the time is over and offers the button again.
- **A capability without a ladder.** No model decides anything here, so there is no quality to raise step by step. The change is on with the installation. Each approval, each unreadable list and each decline is recorded, and the walk after the installation is named above with its steps.
- **Phone and face.** The way in is one button, one tap and the face. The key on both screens is the comparison the owner already knows from linking; the server checks the full key, so a wrong key is refused also when nobody looks. The PIN remains only for passwords, keys and pairings, as before this change. That Face ID really happened is checked by the key only it opens; the walk uses a simulator, and that is said as a limit.
- **The old PIN set again.** The first text of this record was unclear and is corrected. A change through Instar publishes a new generation each time, and a case sets a new PIN and then the old one again: the approval stays ended. Only a settings file edited by hand, there and back, escapes this. Whoever can edit that file can already read the shared token beside it, so nothing is opened that was closed.

### Framework generality

A computer that the owner has linked with the phone opens documents only, and asks for the PIN for everything else. One more yes with Face ID now opens the whole dashboard there.

## Member: Forget ends the conversations on that computer too

- **Harm:** after Forget on the phone the dashboard of that computer closes at once, but the browser that was set up there for conversations keeps its own key. Measured on 26 December 2026 with a real browser and a throwaway agent: with the key alone, and no sign-in, it read the list of conversations, searched them, began a new one, and a message was accepted.
- **Smallest change:** one field in the record of such a browser names the computer and the approval it was set up under. The question whether that approval stands exists already for the dashboard session; it is now asked for the browser too. No new list, no new page and no new step for the owner.
- **Left out on purpose:** a browser set up after the PIN, or before this change, names no computer. It is never matched by name or address and is removed under People, Phones, as today. One yes for documents, dashboard and conversations together needs a new version of the app.

### Summary of the change

DashboardSessionStore.ts says whose sign-in a request carries: the PIN, a linked computer, or one that is lost. mobileBrowserDevices.ts writes the computer into the new record or creates nothing. mobilePairingRoutes.ts asks at every signed request, AgentServer.ts for documents, mobileOwnerDeviceAdmission.ts for work that still waits. linkedDashboard.ts ends what is over, at once and once a minute.

### Decision-point inventory

Which browser belongs to a computer: the one whose setup came with that computer’s sign-in, decided by the server. When it ends: with the approval it was set up under. What is never guessed: a browser without that field.

### 1. Over-block

A new PIN ends the browsers set up under the approval before it, so the owner sets them up once more. A passing failure to read the list refuses one use and ends nothing.

### 2. Under-block

A browser without a computer in its record, from before this change or set up after the PIN, is not ended by Forget. The texts say where it is removed.

### 3. Level-of-abstraction fit

Simplest sound route: the existing question whether an approval stands, the existing list of devices and the existing shared key record.

### Framework generality

A computer linked with the phone can open the dashboard, and from there a browser can be set up for conversations. Forget on the phone closed the dashboard only. It now ends the conversations of that computer as well.

### 4. Signal and authority

The owner ends the access on the phone, as before. No agent and no page can write or change the computer in a record; it is taken from the sign-in once and never edited. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Setting up a browser after the PIN is unchanged. Replacing a browser keeps the rule of the sign-in used for the new one. Removal of a single browser under People, Phones is unchanged.

### 6. External surfaces

Forget in the app does what its words say. On a computer opened with the phone the page for setting up conversations says why one more approval is needed and what to do. The false fault after setting up is gone for everybody. The page about conversations on a forgotten computer shows the known way to sign in.

### 6b. Operator-surface quality

The page on which a browser is set up for conversations keeps its one button. On a computer opened with the phone it now says why one more approval is needed, and then only what to do on the phone. The key stands right under it. After the yes no fault is shown any more. No number of a record, no route and no name of a setting is on it. Agent proposes, operator approves: the owner approves on the phone; the page approves nothing.

### 6c. Delight the user

The person reads why the phone is asked once more, compares one key, is recognised by the face and sees the conversations. Nothing on the page sounds as if something were broken. The pictures come from a real browser with an invented agent and a stand-in for the phone.

1. Clear visual hierarchy: what to do on the phone first, the key under it, the code last.
2. One obvious next action: open the app on the phone.
3. Calm spacing and type: the same card with fewer words.
4. No internal ids or raw formatting: a key both screens show, and plain sentences.
5. On a phone everything stands in one column and nothing runs out of the page.

Waiting for the phone. Narrow window

- Before: upgrades/side-effects/shots/forget-ends-the-conversations-too/before-asked-390.png

![Before: Waiting for the phone. Narrow window](shots/forget-ends-the-conversations-too/before-asked-390.png)

- After: upgrades/side-effects/shots/forget-ends-the-conversations-too/after-asked-390.png

![After: Waiting for the phone. Narrow window](shots/forget-ends-the-conversations-too/after-asked-390.png)

Waiting for the phone

- Before: upgrades/side-effects/shots/forget-ends-the-conversations-too/before-asked-1280.png

![Before: Waiting for the phone](shots/forget-ends-the-conversations-too/before-asked-1280.png)

- After: upgrades/side-effects/shots/forget-ends-the-conversations-too/after-asked-1280.png

![After: Waiting for the phone](shots/forget-ends-the-conversations-too/after-asked-1280.png)

Right after the yes. Narrow window

- Before: upgrades/side-effects/shots/forget-ends-the-conversations-too/before-done-390.png

![Before: Right after the yes. Narrow window](shots/forget-ends-the-conversations-too/before-done-390.png)

- After: upgrades/side-effects/shots/forget-ends-the-conversations-too/after-done-390.png

![After: Right after the yes. Narrow window](shots/forget-ends-the-conversations-too/after-done-390.png)

### 7. Multi-machine posture

The record stands on the machine where the browser was set up. Its end is written to the shared key record, so the other machines of the agent refuse the key too, each as soon as the row arrives.

### 8. Rollback cost

Reverting the commit leaves one extra field that older code ignores; those browsers then stand on their own again and are removed under People, Phones.

### Conclusion

Forget on the phone ends the documents, the dashboard and the conversations that were set up from that dashboard. Browsers set up another way are named as the exception. After the installation a real browser on a throwaway agent is linked, opens the dashboard and is set up for conversations; then Forget, one fresh signed read and one fresh signed message with the key alone. Both must be refused.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Every such browser ends with its approval, at most 30 days after the link. One look a minute ends those whose time ran out. A row that could not be written is tried once per look, never faster, for at most the handful of browsers one machine may hold, and it stops with the first success.

### Evidence pointers

tests/e2e/documents-link-boundaries.test.ts, tests/unit/console-chats-page.test.ts. After the installation a real browser on a throwaway agent is linked, opens the dashboard and is set up for conversations; then Forget, one fresh signed read and one fresh signed message with the key alone. Both must be refused.

### Seen before

- **Tried by hand before the counted runs:** the five dashboard cases of the changed test file and 73 cases of its neighbours, each in its own process, with invented data. The three new cases fail on the code before.
- **Tried with a real browser on the real server code:** before Forget the browser begins a conversation and sends a message; after it the same key is refused for reading, searching, beginning and sending. The phone was a stand-in.
- **Seen in these trials and repaired here:** right after setting up, everybody read that saved messages could not be read, until the next load of the page. The part that keeps unsent messages starts with the page, took a browser without a key for one that had lost it, and never looked again. Nothing was lost. It now looks once more when the conversations open.
- **Found by the two readers and repaired:** a sign-in that could not be confirmed at the moment of setting up would have made a browser without its computer; now nothing is created. An end that could not be written to the shared key record was never tried again; the next look now writes it. The look once a minute started only after a document had been opened; it now always runs. Work that was let in and still waits asks the same question.
- **Limit:** conversations with such a key are served only by the machine that holds its record, and that machine refuses it at the next request. For documents another machine of the agent refuses the key as soon as the row of the shared key record has reached it; a machine that is cut off learns it when it is connected again.
- **Limit:** a message the agent accepted before Forget stays, and what was written stays readable.
- **A new PIN** ends the approval of the computer, and with it the browsers set up under it. A second approval gives new rights only to browsers set up after it. On an agent whose PIN gets its first generation at the first sign-in with the PIN, that happens once by itself.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named five points; all are answered here.

- **A machine that is cut off.** Conversations with such a key are served only by the machine that holds its record, so a separation of the machines does not lengthen them. For documents another machine learns the end from the shared key record, as for every removed phone today. The text now says both, and names the case of a machine that is cut off.
- **A look that repeats.** There is one look a minute and at most one attempt per ended browser in it. One attempt is one line in a file, without a model and without the network. It stops with the first success. A limit on the number of attempts would leave a removed key valid elsewhere after a long fault of the disk, so there is none; each failure is reported.
- **The same path under a lasting fault.** The number of browsers on one machine is limited, so the work of one look is limited too. The key is refused on this machine from the first moment, whether the row is written or not.
- **Everything ends.** The conclusion said more than the change does. It now names documents, dashboard and the conversations set up from that dashboard, and the browsers set up another way as the exception. The walk after the installation tries the key alone, with one fresh read and one fresh message.
- **A new PIN.** That a new PIN ends the approval of a linked computer is the rule of the change before this one, because an owner changes the PIN to lock others out. A key made under that approval would otherwise outlive it. A browser that is set up after the PIN sign-in is not touched.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 26 December 2026, head 8e958c78a6abef1c7bbcea18843992aa870912e9

- The second reader, echo-identity-and-security-levels, gives CODE PASS too, after a first reading with corrections.
- Both readers found the same fault first: a sign-in of a linked computer that could not be confirmed in the moment of setting up looked like a PIN sign-in, and a browser without its computer would have been created. It is refused now, and a case shows that no record is made.
- One damaged record could have stopped the look that ends such browsers until the next start. It is set back in every case now.
- An end that could not be written to the shared key record was never written later. The next look writes it once, with the first time; a case shows it.
- The look once a minute started only after a document had been opened. It hangs on a clock that always runs now.
- Work that was let in before and still waits asks the same question; a case shows it for a browser of a computer and for one that stands alone.
- The readers looked for other doors for such a key and found none beside the signed requests, the two checks for documents and the waiting work.
- Three page files came later: the clearer words for a computer opened with the phone, and a fault shown by mistake. Until now everybody who set up a browser read that saved messages could not be read, until the next load of the page. Both readers read these files: a removed or exchanged key is still named as a fault, and the key stands right under the new words.
- **Pictures reviewed (c1-forgetall):** before-asked-1280.png, after-asked-1280.png, before-asked-390.png, after-asked-390.png, before-done-390.png, after-done-390.png; opened by echo-ladder-operations, not the author, on 27 December 2026: nothing is cut off, only invented data.

Tier 1. Runtime file: src/server/linkedDashboard.ts, src/server/DashboardSessionStore.ts, src/core/MobileDeviceKeys.ts, src/server/mobileBrowserDevices.ts, src/server/mobilePairingRoutes.ts, src/server/mobileOwnerDeviceAdmission.ts, src/server/AgentServer.ts, src/data/awareness/instar-documents.md, docs/specs/instar-document-viewer.md, docs/specs/instar-document-viewer.eli16.md, dashboard/console/chats.js, dashboard/console/outbox-runner.js. Test file: tests/e2e/documents-link-boundaries.test.ts, tests/unit/console-chats-page.test.ts.

- **Harm removed.** After Forget on the phone the dashboard of that computer closes at once, but the browser that was set up there for conversations keeps its own key. Measured on 26 December 2026 with a real browser and a throwaway agent: with the key alone, and no sign-in, it read the list of conversations, searched them, began a new one, and a message was accepted.
- **Smallest change.** One field in the record of such a browser names the computer and the approval it was set up under. The question whether that approval stands exists already for the dashboard session; it is now asked for the browser too. No new list, no new page and no new step for the owner.
- **Left out on purpose.** A browser set up after the PIN, or before this change, names no computer. It is never matched by name or address and is removed under People, Phones, as today. One yes for documents, dashboard and conversations together needs a new version of the app.
- **Over-block and under-block.** Over-block and under-block: which browser loses its conversations.
- **Failure.** If the list of devices cannot be read, or linked computers are switched off, each use is refused with “try again” and nothing ends. If the shared key record cannot be written, the key is refused on this machine all the same, and the look once a minute writes the end later.
- **Does the server wait?** Nobody waits for anything new. Every signed request of such a browser asks once more whether its computer still stands, in memory and in the list of devices that is read anyway.
- **Layer and authority.** The owner ends the access on the phone, as before. No agent and no page can write or change the computer in a record; it is taken from the sign-in once and never edited. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The record stands on the machine where the browser was set up. Its end is written to the shared key record, so the other machines of the agent refuse the key too, each as soon as the row arrives.
- **External surfaces.** Forget in the app does what its words say. On a computer opened with the phone the page for setting up conversations says why one more approval is needed and what to do. The false fault after setting up is gone for everybody. The page about conversations on a forgotten computer shows the known way to sign in.
- **Rollback.** Reverting the commit leaves one extra field that older code ignores; those browsers then stand on their own again and are removed under People, Phones.
- LIVE: on with the installation

### Seen before

- **Tried by hand before the counted runs:** the five dashboard cases of the changed test file and 73 cases of its neighbours, each in its own process, with invented data. The three new cases fail on the code before.
- **Tried with a real browser on the real server code:** before Forget the browser begins a conversation and sends a message; after it the same key is refused for reading, searching, beginning and sending. The phone was a stand-in.
- **Seen in these trials and repaired here:** right after setting up, everybody read that saved messages could not be read, until the next load of the page. The part that keeps unsent messages starts with the page, took a browser without a key for one that had lost it, and never looked again. Nothing was lost. It now looks once more when the conversations open.
- **Found by the two readers and repaired:** a sign-in that could not be confirmed at the moment of setting up would have made a browser without its computer; now nothing is created. An end that could not be written to the shared key record was never tried again; the next look now writes it. The look once a minute started only after a document had been opened; it now always runs. Work that was let in and still waits asks the same question.
- **Limit:** conversations with such a key are served only by the machine that holds its record, and that machine refuses it at the next request. For documents another machine of the agent refuses the key as soon as the row of the shared key record has reached it; a machine that is cut off learns it when it is connected again.
- **Limit:** a message the agent accepted before Forget stays, and what was written stays readable.
- **A new PIN** ends the approval of the computer, and with it the browsers set up under it. A second approval gives new rights only to browsers set up after it. On an agent whose PIN gets its first generation at the first sign-in with the PIN, that happens once by itself.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named five points; all are answered here.

- **A machine that is cut off.** Conversations with such a key are served only by the machine that holds its record, so a separation of the machines does not lengthen them. For documents another machine learns the end from the shared key record, as for every removed phone today. The text now says both, and names the case of a machine that is cut off.
- **A look that repeats.** There is one look a minute and at most one attempt per ended browser in it. One attempt is one line in a file, without a model and without the network. It stops with the first success. A limit on the number of attempts would leave a removed key valid elsewhere after a long fault of the disk, so there is none; each failure is reported.
- **The same path under a lasting fault.** The number of browsers on one machine is limited, so the work of one look is limited too. The key is refused on this machine from the first moment, whether the row is written or not.
- **Everything ends.** The conclusion said more than the change does. It now names documents, dashboard and the conversations set up from that dashboard, and the browsers set up another way as the exception. The walk after the installation tries the key alone, with one fresh read and one fresh message.
- **A new PIN.** That a new PIN ends the approval of a linked computer is the rule of the change before this one, because an owner changes the PIN to lock others out. A key made under that approval would otherwise outlive it. A browser that is set up after the PIN sign-in is not touched.

### Framework generality

A computer linked with the phone can open the dashboard, and from there a browser can be set up for conversations. Forget on the phone closed the dashboard only. It now ends the conversations of that computer as well.
