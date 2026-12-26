# Side-Effects Review — Group: declining needs no written reason, sections of conversations close, and a release test is steady

**Version / slug:** `group-no-reason-needed-sections-close-steady-test`

**Change class:** correction — corrects: observed: on 26 December 2026 the decline form for a permission request stopped at an empty field with the words A short reason is needed to decline, shown in Chrome with a made-up request; on 26 December 2026, in Chrome with made-up chats, the section Projects on the page of conversations could not be closed, and a project with one conversation took two taps; on 26 December 2026 a full test run was red in the release test although the change under test had no part in it: a copy of a small repository met a lock file that git had just removed — surface: the decline step for permission requests on both dashboards, the PIN route and the phone route and the list of conversations in the dashboard, on phone and computer and the test of saving and sending a release

1. **Harm, one per member:** (1) An agent asks for permission, and the owner wants to say no. The form refused an empty field: "A short reason is needed to decline." Saying no therefore cost more work than saying yes, and on a phone that means typing. Reproduced in Chrome with a made-up request. (2) On the page of conversations the section Projects could not be closed, so on a phone everything below it was far down. A project with only one conversation was drawn as a folder around it: two taps to reach it, and the row said "1 conversation" instead of what was written last. Read in the code and seen in Chrome with made-up chats. (3) A full test run of a change was red although that change had no part in it, and had to be repeated. Seen once in this file, on 26 December 2026. The same fault hit another test on 12, 17 and 19 December.
2. **Smallest change:** (1) The explanation becomes optional in the one store, on its two routes and in both dashboards. Every proof of the owner stays as it is. (2) One shared button for the headings Projects and Groups, and one rule for a row with a single conversation. (3) The test keeps the two settings of the shared test setup that switch the maintenance off, instead of deleting them with the other git settings.
3. **Left out:** (1) Approving, the proof by PIN or by the signed phone action, the pause of one hour before the same request may come again, and the separate feature for disagreeing with an agent. The iPhone and Mac apps ask for a reason until their own next versions; the session that owns both apps has accepted that work. (2) Projects and groups with several conversations, the search, the flat list, the order of the rows, the data that is read and the pages behind the links. (3) A second try of the copy, the shared setup itself, and the tests that delete the same settings but copy no repository.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The reason is optional in the store, on both routes and on both dashboards; the proof of the owner stays | group-no-reason-needed-sections-close-steady-test.md | upgrades/side-effects/no-reason-needed-sections-close-steady-test.eli16.md |
| The headings Projects and Groups are buttons, and a project with one conversation is that conversation | group-no-reason-needed-sections-close-steady-test.md | upgrades/side-effects/no-reason-needed-sections-close-steady-test.eli16.md |
| The test keeps the two settings that switch the background helper of git off | group-no-reason-needed-sections-close-steady-test.md | upgrades/side-effects/no-reason-needed-sections-close-steady-test.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A reason that is not text is refused instead of being read as empty. Nobody sends one from our pages.
2. **Under-block:** A refusal without a reason tells the agent only that the answer is no. A single chat no longer shows the folder sign. That it is a project is told by the heading above it, its state and the link in the open chat.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The pause before a repeated request does not look at the reason. An older app that sends a reason keeps working. Search and the flat list do not use the sections, and the unread numbers come from the same count as before. The release test uses the shared setup of all tests as it is.
6. **External surfaces:** two dashboards, the PIN route and the phone route: the reason becomes optional, while paths, proof and answers stay; the list of conversations in the dashboard: two headings become buttons, single chats lose the folder around them, and an open chat of a project shows the link Open project; nothing for users; one test file.
7. **Multi-machine posture:** as in the members' records: a permission request is held and decided on the machine that made it, as before; a decision sent to an older machine may still be refused there, and the request then stays open. The page shows the conversations of every machine as before, and the choice of a closed section stays in the browser of that one device.
8. **Rollback cost:** revert the commit, or one member's files. No migration. A refusal stored without a reason stays valid; an older version reads it as a refusal with no text.

## Framework generality

The request, the decision and the pages are the same for claude-code, codex-cli and gemini-cli. The test does not depend on the program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Declining without a reason: without the change exactly the eight planned cases of 120 fail. With it, joined with the main branch of 26 December and taken over three runs, 1556 unit, 431 integration and 148 end-to-end cases pass, none skipped.
- The list of conversations: without the change exactly the five planned cases of 76 fail. With it, joined with the main branch of 26 December, 453 unit, 27 integration and 6 end-to-end cases pass, none skipped.
- The release test: without the change exactly the one new case fails. With it 117 of 118 cases pass and one is skipped, the existing case that asks GitHub directly. Measured apart from it: with the helper running, 4 of 348 copies failed with the same error at the same place; without it all 502 worked.

## 6b. Operator-surface quality

In the form after Decline only the words in the field change: the permission stays first, then an optional field, then the PIN and one main button. On the page of conversations two headings become buttons, and rows with one conversation lose the folder around them. The old page of permission slips keeps its hand-written form under Advanced, and a marker in its file says so. A closed heading still shows what is unread and the most serious state inside. No internal word is shown, and at 390 pixels nothing runs off the side.

## 6c. Delight the user

Saying no takes two steps: Decline, and the PIN. A long list of conversations becomes short with one press, and a small project is one tap away.

The pictures show a made-up request and made-up chats in Chrome on 26 December 2026, no live dashboard and no physical phone.

The form after pressing Decline, phone:

Before: upgrades/side-effects/shots/decline-without-a-reason/before-sheet-390.png
After: upgrades/side-effects/shots/decline-without-a-reason/after-sheet-390.png

The form after pressing Decline, computer:

Before: upgrades/side-effects/shots/decline-without-a-reason/before-sheet-1280.png
After: upgrades/side-effects/shots/decline-without-a-reason/after-sheet-1280.png

Pressing Decline with PIN on an empty field, phone:

Before: upgrades/side-effects/shots/decline-without-a-reason/before-empty-390.png
After: upgrades/side-effects/shots/decline-without-a-reason/after-empty-390.png

Pressing Decline with PIN on an empty field, computer:

Before: upgrades/side-effects/shots/decline-without-a-reason/before-empty-1280.png
After: upgrades/side-effects/shots/decline-without-a-reason/after-empty-1280.png

The list with both sections open, phone:

Before: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-390.png
After: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-open-390.png

The list with both sections open, computer:

Before: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-1280.png
After: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-open-1280.png

The section Projects closed; before, it could not be closed, phone:

Before: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-390.png
After: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-closed-390.png

The section Projects closed; before, it could not be closed, computer:

Before: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-1280.png
After: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-closed-1280.png

An open chat of a project with one conversation, with its link to the project; before, the link stood on the folder row, phone:

Before: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-390.png
After: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-chat-project-390.png

An open chat of a project with one conversation, with its link to the project; before, the link stood on the folder row, computer:

Before: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-1280.png
After: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-chat-project-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing new is started or sent.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for declining without a reason, three possible points, answered in the record, one run for the list of conversations, one possible point, answered in the record, one run for the release test, one point, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the pages), each one opened:** upgrades/side-effects/shots/decline-without-a-reason/before-sheet-390.png, upgrades/side-effects/shots/decline-without-a-reason/after-sheet-390.png, upgrades/side-effects/shots/decline-without-a-reason/before-sheet-1280.png, upgrades/side-effects/shots/decline-without-a-reason/after-sheet-1280.png, upgrades/side-effects/shots/decline-without-a-reason/before-empty-390.png, upgrades/side-effects/shots/decline-without-a-reason/after-empty-390.png, upgrades/side-effects/shots/decline-without-a-reason/before-empty-1280.png, upgrades/side-effects/shots/decline-without-a-reason/after-empty-1280.png, upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-390.png, upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-open-390.png, upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-1280.png, upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-open-1280.png, upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-closed-390.png, upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-closed-1280.png, upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-chat-project-390.png, upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-chat-project-1280.png. The words are as the record says, and nothing is cut at the side.

## Agent proposes, operator approves

1. **Does the operator approve a pre-filled request rather than construct one?** Yes. The request already names the person, the action and the duration. The owner chooses Approve or Decline and still proves the decision. Only the written explanation for declining becomes optional.
2. **Is the authority text authored by the server from structured data?** Yes. The server builds the headline from the resolved person, the allowed action and the duration. The explanation of the agent stays separate, and an optional reply cannot change or grant the permission.

## Member: Declining a permission request needs no written reason

- **Harm:** an agent asks for permission, and the owner wants to say no. The form refused an empty field: "A short reason is needed to decline." Saying no therefore cost more work than saying yes, and on a phone that means typing. Reproduced on 26 December 2026 in Chrome with a made-up request.
- **Smallest change:** the explanation becomes optional in the one store, on its two routes and in both dashboards. Every proof of the owner stays as it is.
- **Left out on purpose:** approving, the proof by PIN or by the signed phone action, the pause of one hour before the same request may come again, and the separate feature for disagreeing with an agent. The iPhone and Mac apps ask for a reason until their own next versions; the session that owns both apps has accepted that work and starts it when this change is on main. The specification mentions a label for an earlier refusal; the page does not draw one, and this change adds none.

### Summary of the change

AuthorizationRequestStore.deny accepts an omitted, empty or blank reason and then stores none. The PIN route passes the field on, so that a malformed one is refused instead of being read as empty. The phone route treats an omitted reason as empty text in both steps and signs exactly what was sent. Both dashboards send the PIN alone if the field is empty; Cancel sends nothing. Two specifications with their plain pages and two reference pages say the same. Tier 1.

### Decision-point inventory

The owner still decides, and still proves it with the PIN or the signed phone action, before anything is changed. Only the duty to explain is gone.

### 1. Over-block

A malformed reason is refused. Nobody sends one from our pages.

### 2. Under-block

A refusal without a reason tells the agent only that the answer is no. It cannot read why, and it may ask again after an hour, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the one store that required the reason, and the three places that asked for it in front of it.

### Framework generality

No difference: the request, the decision and the pages are the same for claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

The owner decides, as before. The program only stops demanding an explanation. No agent gets a new right. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The pause before a repeated request looks at the agent, the person, the action, the state and the time, not at the reason. The feature for disagreeing with an agent has its own record and is untouched. An older app that sends a reason keeps working.

### 6. External surfaces

Two dashboards, the PIN route and the phone route. In both routes the reason becomes optional; paths, proof and answers stay. A refusal without a reason has no denyReason field. No stored record is rewritten.

### 6b. Operator-surface quality

One surface changes: the form the owner sees after pressing Decline. The first thing on it stays the permission in plain words, then an optional field, then the PIN and one main button. No new page, no new step, and nothing the owner has to type except the PIN. The old page keeps its hand-written form under Advanced; the marker says so, the form itself is not changed.

### Agent proposes, operator approves

1. **Does the operator approve a pre-filled request rather than construct one?** Yes. The request already names the person, action and duration. The owner chooses Approve or Decline and still proves the decision. Only the written explanation for declining becomes optional.
2. **Is the authority text authored by the server from structured data?** Yes. The server builds the headline from the resolved person, allowed action and duration. The agent’s explanation stays separate. An optional reply cannot change the proposed permission or grant it.

### 6c. Delight the user

Saying no takes two steps now: Decline, and the PIN. Nobody has to write an explanation first.

1. Clear visual hierarchy: the permission in plain words stands above the field.
2. One obvious next action: "Decline with PIN" stands out beside a quieter Cancel.
3. Calm spacing and type: the form keeps its layout; only the words in the field change.
4. No internal ids or raw formatting: a permission and a duration in plain words.
5. Polish matched across surfaces: the phone sheet and the computer panel say the same. The pictures cover the web dashboard only. Native clients ship separately.

The pictures show a made-up request. Nothing was sent from them.

The form after pressing Decline. Phone

- Before: upgrades/side-effects/shots/decline-without-a-reason/before-sheet-390.png

![Before: The form after pressing Decline. Phone](shots/decline-without-a-reason/before-sheet-390.png)

- After: upgrades/side-effects/shots/decline-without-a-reason/after-sheet-390.png

![After: The form after pressing Decline. Phone](shots/decline-without-a-reason/after-sheet-390.png)

The form after pressing Decline. Computer

- Before: upgrades/side-effects/shots/decline-without-a-reason/before-sheet-1280.png

![Before: The form after pressing Decline. Computer](shots/decline-without-a-reason/before-sheet-1280.png)

- After: upgrades/side-effects/shots/decline-without-a-reason/after-sheet-1280.png

![After: The form after pressing Decline. Computer](shots/decline-without-a-reason/after-sheet-1280.png)

Pressing Decline with PIN on an empty field. Phone

- Before: upgrades/side-effects/shots/decline-without-a-reason/before-empty-390.png

![Before: Pressing Decline with PIN on an empty field. Phone](shots/decline-without-a-reason/before-empty-390.png)

- After: upgrades/side-effects/shots/decline-without-a-reason/after-empty-390.png

![After: Pressing Decline with PIN on an empty field. Phone](shots/decline-without-a-reason/after-empty-390.png)

Pressing Decline with PIN on an empty field. Computer

- Before: upgrades/side-effects/shots/decline-without-a-reason/before-empty-1280.png

![Before: Pressing Decline with PIN on an empty field. Computer](shots/decline-without-a-reason/before-empty-1280.png)

- After: upgrades/side-effects/shots/decline-without-a-reason/after-empty-1280.png

![After: Pressing Decline with PIN on an empty field. Computer](shots/decline-without-a-reason/after-empty-1280.png)

### 7. Multi-machine posture

The request is held and decided on the machine that made it, as before. A decision sent to an older machine may still be refused there; the request then stays open and is shown as open.

### 8. Rollback cost

Revert the commit. A refusal stored without a reason stays valid; an older version reads it as a refusal with no text.

### Conclusion

Declining needs no written reason any more, and the proof is the same. Read in the program and tried in Chrome on 26 December 2026. No time was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is started, sent or repeated.

### Evidence pointers

tests/unit/AuthorizationRequestStore.test.ts, tests/unit/console-mandates.test.ts, tests/unit/dashboard-mandatesTab.test.ts, tests/unit/mobile-native-permissions.test.ts, tests/integration/authorization-request-routes.test.ts, tests/integration/mobile-native-permissions.test.ts and tests/e2e/authorization-request-lifecycle.test.ts. Read in the program and tried in Chrome on 26 December 2026. No time was measured.

### Seen before

- **Searched:** both dashboards, the PIN route, the phone route, the store, every test of them, what has landed on these files and open changes.
- **Found:** one store refuses an empty reason, and three places in front of it refuse it too. A change that landed before closes only the sheet that sent the decision; it stays.
- **Not a repeat:** no earlier change made the reason optional.

### Constitution check

One completed run on the first version of this record, 113 rules checked. It named three possible points and no certain fault:

- **Judgment Within Floors.** It asks whether the fixed pause of one hour after a refusal should depend on the case. The pause is older than this change and is not touched. It protects the owner from being asked the same thing again at once.
- **No Deferrals.** The iPhone and Mac apps ask for a reason until their next versions. This is not left open: the server must accept an empty reason first, because an older server would refuse it. The session that owns both apps has accepted the work and gets the landing commit of this change.
- **Live-User-Channel Proof Before Done.** The first version said that declining is now as easy as approving. The pictures end at the PIN prompt, so that was too much, and the sentence was changed. What is proved: the form in Chrome up to the prompt, and the whole way through the PIN route and the phone route by the tests, one of them against a started server.

### Second-pass review

**Reviewer:** Ladder Operations and the session for identity and security levels, which did not build the change, both read the code. Design Standards, which did not build it either, looked at all eight pictures.

**Verdict:** PASS on the code twice and PASS on the look, on 26 December 2026.

1. The PIN check still runs before anything is read from the request, and the signed phone action still names the exact request.
2. Omitted, empty and blank reasons are stored as no reason. A reason that is not text is refused instead of being read as empty.
3. On the phone the challenge and the answer are built the same way, so a changed reason between the two is refused.
4. A repeated refusal keeps the first record, and the pause of one hour does not look at the reason.
5. Design Standards: the permission, the optional field and both buttons fit at 390 and 1280 pixels, and an empty field now leads to the PIN prompt. Sending and the owner proof were not part of that look; the tests cover them.

**Pictures reviewed (Design Standards):** before-sheet-390.png, after-sheet-390.png, before-sheet-1280.png, after-sheet-1280.png, before-empty-390.png, after-empty-390.png, before-empty-1280.png and after-empty-1280.png.

Tier 1. Runtime file: src/core/AuthorizationRequestStore.ts, src/server/routes.ts, src/server/mobilePermissionsRoutes.ts, src/server/CapabilityIndex.ts, dashboard/console/mandates-model.js, dashboard/console/mandates.js and dashboard/mandates.js. Test file: tests/unit/AuthorizationRequestStore.test.ts, tests/unit/console-mandates.test.ts, tests/unit/dashboard-mandatesTab.test.ts, tests/unit/mobile-native-permissions.test.ts, tests/integration/authorization-request-routes.test.ts, tests/integration/mobile-native-permissions.test.ts and tests/e2e/authorization-request-lifecycle.test.ts.

- **Harm removed.** An agent asks for permission, and the owner wants to say no. The form refused an empty field: "A short reason is needed to decline." Saying no therefore cost more work than saying yes, and on a phone that means typing. Reproduced on 26 December 2026 in Chrome with a made-up request.
- **Smallest change.** The explanation becomes optional in the one store, on its two routes and in both dashboards. Every proof of the owner stays as it is.
- **Left out on purpose.** Approving, the proof by PIN or by the signed phone action, the pause of one hour before the same request may come again, and the separate feature for disagreeing with an agent. The iPhone and Mac apps ask for a reason until their own next versions; the session that owns both apps has accepted that work and starts it when this change is on main. The specification mentions a label for an earlier refusal; the page does not draw one, and this change adds none.
- **Over-block and under-block.** A reason that is not text, also an explicit null, is refused with 400 as malformed. An omitted or empty one is accepted.
- **Failure.** If the server refuses, the page shows it and the request stays open. No reason is made up and nothing is sent a second time.
- **Does the server wait?** No. The same single call decides the request.
- **Layer and authority.** The owner decides, as before. The program only stops demanding an explanation. No agent gets a new right. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The request is held and decided on the machine that made it, as before. A decision sent to an older machine may still be refused there; the request then stays open and is shown as open.
- **External surfaces.** Two dashboards, the PIN route and the phone route. In both routes the reason becomes optional; paths, proof and answers stay. A refusal without a reason has no denyReason field. No stored record is rewritten.
- **Rollback.** Revert the commit. A refusal stored without a reason stays valid; an older version reads it as a refusal with no text.

### Seen before

- **Searched:** both dashboards, the PIN route, the phone route, the store, every test of them, what has landed on these files and open changes.
- **Found:** one store refuses an empty reason, and three places in front of it refuse it too. A change that landed before closes only the sheet that sent the decision; it stays.
- **Not a repeat:** no earlier change made the reason optional.

### Constitution check

One completed run on the first version of this record, 113 rules checked. It named three possible points and no certain fault:

- **Judgment Within Floors.** It asks whether the fixed pause of one hour after a refusal should depend on the case. The pause is older than this change and is not touched. It protects the owner from being asked the same thing again at once.
- **No Deferrals.** The iPhone and Mac apps ask for a reason until their next versions. This is not left open: the server must accept an empty reason first, because an older server would refuse it. The session that owns both apps has accepted the work and gets the landing commit of this change.
- **Live-User-Channel Proof Before Done.** The first version said that declining is now as easy as approving. The pictures end at the PIN prompt, so that was too much, and the sentence was changed. What is proved: the form in Chrome up to the prompt, and the whole way through the PIN route and the phone route by the tests, one of them against a started server.

### Framework generality

No difference: the request, the decision and the pages are the same for claude-code, codex-cli and gemini-cli.

## Member: Sections in the list of conversations close, and a single chat stands for itself

- **Harm:** on the page of conversations the section Projects could not be closed, so on a phone everything below it was far down. A project with only one conversation was drawn as a folder around that one conversation: two taps to reach it, and the row said "1 conversation" instead of what was written last. Read in the code and seen in Chrome with made-up chats on 26 December 2026.
- **Smallest change:** one shared button for the headings Projects and Groups, and one rule for a row with a single conversation.
- **Left out on purpose:** projects and groups with several conversations, the search, the flat list, the order of the rows, the data that is read and the pages behind the links.

### Summary of the change

chats.js draws both headings through one function with a real button, aria-expanded and a stored state per section; a closed heading shows the most serious state of the projects inside, in the same mark as on the row; the tree, the counts and the projects are published together, so no redraw mixes old and new; focus stays on the heading after the redraw. A project or group whose hierarchy has exactly one conversation is drawn as that conversation, with the state of the project. The header of an open chat gets the link Open project from the same project read. console.css aligns the single rows. Tier 1.

### Decision-point inventory

None. The page only shows; it decides nothing.

### 1. Over-block

Nothing is refused.

### 2. Under-block

A single chat no longer shows the folder sign. That it is a project is told by the heading above it, its state and the link in the open chat.

### 3. Level-of-abstraction fit

Simplest sound route: the page that draws the list; the server and its answers stay as they are.

### Framework generality

No difference: the page shows the same conversations for claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The unread numbers come from the same count as before. Search and the flat list do not use the sections.

### 6. External surfaces

One page of the dashboard. The headings Projects and Groups become buttons, single chats lose the folder around them, and an open chat of a project shows the link Open project.

### 6b. Operator-surface quality

Two headings become buttons, and rows with one conversation lose the folder around them. No raw values or ids are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

A long list becomes short with one press, and a small project is one tap away.

1. Clear visual hierarchy: headings, then projects and chats, each with its name first.
2. One obvious next action: a row opens its chat; only a real folder shows an arrow.
3. Calm spacing and type: fewer rows that say only how many conversations are inside.
4. No internal ids or raw formatting: names, states and the last message in plain words.
5. Polish matched across surfaces: phone and computer behave the same; the link in the chat is large enough for a thumb.

The pictures show both versions with made-up chats in Chrome on 26 December 2026. They do not show a live dashboard or a physical phone. The number beside a closed heading is the sum of the unread messages in it.

The list with both sections open. Phone

- Before: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-390.png

![Before: The list with both sections open. Phone](shots/chat-sections-close-and-single-chats-stand-alone/before-open-390.png)

- After: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-open-390.png

![After: The list with both sections open. Phone](shots/chat-sections-close-and-single-chats-stand-alone/after-open-390.png)

The list with both sections open. Computer

- Before: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-1280.png

![Before: The list with both sections open. Computer](shots/chat-sections-close-and-single-chats-stand-alone/before-open-1280.png)

- After: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-open-1280.png

![After: The list with both sections open. Computer](shots/chat-sections-close-and-single-chats-stand-alone/after-open-1280.png)

The section Projects closed: the heading keeps the unread number and says that a project inside needs you. Before, it could not be closed. Phone

- Before: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-390.png

![Before: The section Projects closed: the heading keeps the unread number and says that a project inside needs you. Before, it could not be closed. Phone](shots/chat-sections-close-and-single-chats-stand-alone/before-open-390.png)

- After: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-closed-390.png

![After: The section Projects closed: the heading keeps the unread number and says that a project inside needs you. Before, it could not be closed. Phone](shots/chat-sections-close-and-single-chats-stand-alone/after-closed-390.png)

The section Projects closed: the heading keeps the unread number and says that a project inside needs you. Before, it could not be closed. Computer

- Before: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-1280.png

![Before: The section Projects closed: the heading keeps the unread number and says that a project inside needs you. Before, it could not be closed. Computer](shots/chat-sections-close-and-single-chats-stand-alone/before-open-1280.png)

- After: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-closed-1280.png

![After: The section Projects closed: the heading keeps the unread number and says that a project inside needs you. Before, it could not be closed. Computer](shots/chat-sections-close-and-single-chats-stand-alone/after-closed-1280.png)

An open chat of a project with one conversation, with its link to the project; before, the link stood on the folder row. Phone

- Before: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-390.png

![Before: An open chat of a project with one conversation, with its link to the project; before, the link stood on the folder row. Phone](shots/chat-sections-close-and-single-chats-stand-alone/before-open-390.png)

- After: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-chat-project-390.png

![After: An open chat of a project with one conversation, with its link to the project; before, the link stood on the folder row. Phone](shots/chat-sections-close-and-single-chats-stand-alone/after-chat-project-390.png)

An open chat of a project with one conversation, with its link to the project; before, the link stood on the folder row. Computer

- Before: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-1280.png

![Before: An open chat of a project with one conversation, with its link to the project; before, the link stood on the folder row. Computer](shots/chat-sections-close-and-single-chats-stand-alone/before-open-1280.png)

- After: upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-chat-project-1280.png

![After: An open chat of a project with one conversation, with its link to the project; before, the link stood on the folder row. Computer](shots/chat-sections-close-and-single-chats-stand-alone/after-chat-project-1280.png)

### 7. Multi-machine posture

The page shows the conversations of every machine, as before. Whether a section is closed is remembered in the browser of that one device and is not shared.

### 8. Rollback cost

Revert the commit. The remembered choice stays unused in the browser and does no harm.

### Conclusion

A long list can be made short, and a project with one chat is one tap away. Seen in Chrome at two sizes on 26 December 2026. No time was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is started, sent or repeated.

### Evidence pointers

tests/unit/console-chats-page.test.ts. Seen in Chrome at two sizes on 26 December 2026. No time was measured.

### Seen before

- **Searched:** the page, its styles, its tests, what has landed on both files and open changes.
- **Found:** the row of a group already opened and closed; the headings did not. The link to the board of a project stood only on the folder row.
- **Not a repeat:** an earlier change added the headings; none made them close.

### Constitution check

One completed run on the change as it lands, 113 rules checked. It named one possible point and no certain fault; an earlier run also named the first point below. Both are answered here:

- **Always a Multi-Machine Entity.** Which section is closed is remembered only by this one browser. That is on purpose: on a phone a person closes a section to save room, on a large screen the same section may stay open. It is a matter of the screen and not of the agent, and the page already keeps other choices of the view in the browser.
- **An Instar Agent Always Serves a Team.** Names, last messages, unread numbers and the link to a project come from the reads the page already makes, with the same sign-in and the same limits for every person. Nobody sees a conversation or a project through this change that the server did not already give to them.

### Second-pass review

**Reviewer:** No Security Stalls, a separate session that did not write the code. Jev read the meaning and Design Standards the look, each independently. One Decision Card opened the pictures of the closed headings at both sizes and said yes.

**Verdict:** PASS on the code, the meaning and the look, on 26 December 2026, by reading the change and looking at pictures with made-up chats. The proof is the run named in this record, not this reading.

1. Both headings use one real button that keyboard and screen reader can use; the focus stays on it after the redraw.
2. A closed section keeps its unread number, and the chat that is open stays in the list.
3. A group stays a group when its hierarchy has more members than this page has loaded.
4. The link to the project is not lost: it moves from the folder row to the top of the open chat.
5. A closed heading names the most serious state of the projects inside, so closing hides no warning. The mark is the one the rows already use.
6. The tree, the counts and the projects are published together. That this happens in one go has no case of its own; it was read in the code.
7. The bar on top of the pictures says that it could not check what needs you: the made-up server has no such list.

**Pictures reviewed (One Decision Card):** upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-390.png, upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/before-open-1280.png, upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-open-390.png, upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-open-1280.png, upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-closed-390.png, upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-closed-1280.png, upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-chat-project-390.png and upgrades/side-effects/shots/chat-sections-close-and-single-chats-stand-alone/after-chat-project-1280.png. Each was opened by a non-author. Besides the arrow at the heading they show: a project with one conversation has no arrow of its own any more, it shows its last message and opens the conversation directly; a project with two keeps its count and its arrow.

Tier 1. Runtime file: dashboard/console/chats.js and dashboard/console/console.css. Test file: tests/unit/console-chats-page.test.ts.

- **Harm removed.** On the page of conversations the section Projects could not be closed, so on a phone everything below it was far down. A project with only one conversation was drawn as a folder around that one conversation: two taps to reach it, and the row said "1 conversation" instead of what was written last. Read in the code and seen in Chrome with made-up chats on 26 December 2026.
- **Smallest change.** One shared button for the headings Projects and Groups, and one rule for a row with a single conversation.
- **Left out on purpose.** Projects and groups with several conversations, the search, the flat list, the order of the rows, the data that is read and the pages behind the links.
- **Over-block and under-block.** A group whose other chats are not loaded on this page stays a group, although only one chat is visible.
- **Failure.** If the browser refuses to store the choice, the section still closes and opens; it is only forgotten at the next visit.
- **Does the server wait?** No. The page asks the server for nothing new.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page shows the conversations of every machine, as before. Whether a section is closed is remembered in the browser of that one device and is not shared.
- **External surfaces.** One page of the dashboard. The headings Projects and Groups become buttons, single chats lose the folder around them, and an open chat of a project shows the link Open project.
- **Rollback.** Revert the commit. The remembered choice stays unused in the browser and does no harm.

### Seen before

- **Searched:** the page, its styles, its tests, what has landed on both files and open changes.
- **Found:** the row of a group already opened and closed; the headings did not. The link to the board of a project stood only on the folder row.
- **Not a repeat:** an earlier change added the headings; none made them close.

### Constitution check

One completed run on the change as it lands, 113 rules checked. It named one possible point and no certain fault; an earlier run also named the first point below. Both are answered here:

- **Always a Multi-Machine Entity.** Which section is closed is remembered only by this one browser. That is on purpose: on a phone a person closes a section to save room, on a large screen the same section may stay open. It is a matter of the screen and not of the agent, and the page already keeps other choices of the view in the browser.
- **An Instar Agent Always Serves a Team.** Names, last messages, unread numbers and the link to a project come from the reads the page already makes, with the same sign-in and the same limits for every person. Nobody sees a conversation or a project through this change that the server did not already give to them.

### Framework generality

No difference: the page shows the same conversations for claude-code, codex-cli and gemini-cli.

## Member: The repositories of the release test start no background git maintenance

### Three questions

1. **Harm removed, and how often:** a full test run of a change was red although that change had no part in it. Seen once in this file, on 26 December 2026, on the M5; the run has to be repeated. The same fault hit another test on 12, 17 and 19 December.
2. **Smallest change:** the test keeps the two settings of the shared test setup that switch the maintenance off, instead of deleting them with the other GIT_ settings. One new case checks it.
3. **Left out on purpose:** a second try of the copy, the shared setup itself, and the tests that delete the same settings but copy no repository.

### What is known and what is inferred

- Known: git starts its maintenance in the background after a commit; it adds and removes a lock file in .git/objects. With that maintenance running beside it, 4 of 348 copies failed with the error of the red run, at the same line; without it, 0 of 502.
- Known: every other test that commits and then copies a repository was looked at: each has the setting, either from the shared setup or by its own line.

### What changes

- `tests/unit/release-local-steps.test.ts`: `cleanEnv` keeps `GIT_TEMPLATE_DIR` and `GIT_TEST_MAINT_AUTO_DETACH`; the new case reads `maintenance.auto` in the three copied repositories.

### 1. Over-block

None.

### 2. Under-block

A setting named GIT_TEMPLATE_DIR from the machine itself cannot come in: the shared setup deletes it first and then sets its own.

### 3. Level-of-abstraction fit

In the place that builds the settings for git in this test.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The two settings come from tests/vitest-setup.ts, which sets them for every test. This test removed them again.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: nothing works in the repository while the test copies it. The wider way, a second try of the copy, is out: it would hide the cause and could copy a half-finished state. Failure prevented: a red run for a change that is not the cause. Guard: the new case, which fails with the old line.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** this file and its history, all tests that commit and then copy a repository, the shared test setup, the record of test runs since 30 November
- **Found:** the same fault in the test of the branch manager on 12, 17 and 19 December, and the setting in the shared setup that cured it
- **Differs:** this test deleted that setting, so the cure did not reach it.

### Constitution check

26 December 2026, 14:31 PT, one run on the draft, completed, 113 standards, ONE POINT: the new case reads the setting in the copied repositories, not that git really stays quiet. ANSWER: right about the case; that git obeys the setting was measured apart from it. With the setting on, a commit starts the maintenance; with it off, git's own trace shows none, in both git versions we use (2.50.1 and 2.56.1). The case is there to notice when the setting gets lost again, which is what happened. The change is the same.

### Second-pass review

**Reviewer:** Ladder Operations (non-author): CODE PASS on 61cd628b, 26 December 2026. The two settings are the ones the shared test setup sets, and both clone and init take the folder; the planned red fails exactly the one new case.
