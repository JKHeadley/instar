# Side-Effects Review — Group: a tunnel switched off on purpose is no failure, a plain yes to a settings question is explained, and a card is answered with Yes

**Version / slug:** `group-a-switched-off-tunnel-and-a-plain-yes`

**Change class:** correction — corrects: observed: seen on 25 December 2026 in the code of the day: with the tunnel switched off in the settings, every run of the job that renews the dashboard link counts as a failure; reported on 13 December 2026: a person answered a settings question with a plain yes, nothing changed, and nobody said why; on 25 December 2026 three project cards asked the owner a yes-or-no question, and the only button for yes said Done and then asked what was done — surface: the job list and the job that renews the dashboard link and settings questions in a Telegram conversation and the project cards on the Work Board

1. **Harm, one per member:** (1) A job renews the link to the dashboard in Telegram. If the owner has switched the tunnel off in the settings, there is no such link, on purpose. The job still counted a failure on every run. Seen on 25 December 2026 in the code of the day. (2) The agent asks in Telegram whether a setting may be changed. Only a yes sent as a reply to that question counts. A person who simply writes "yes" changes nothing, and nobody tells them why. Reported on 13 December 2026. (3) On 25 December 2026 three project cards asked the owner a yes-or-no question, and the only button for yes said "Done" and then asked what was done.
2. **Smallest change:** (1) If the settings say off and there is no address, the server answers "skipped" with the reason, as it already does for an agent without Telegram. (2) If exactly one question is open and its owner writes a plain yes, the agent is told so, and that nothing has been approved. It sends the question again and says in one sentence how to confirm. (3) On these cards the same button says "Yes" and carries the note "Yes" itself. Two dashboard files, no server code.
3. **Left out:** (1) Every real failure: a tunnel that is switched on but absent or without an address, and Telegram that is set up but not running. (2) What counts as a yes: still only a reply to the question. A real reply, "yes to all", every other text and every message from another person go the same way as before. (3) Every other card; the order and look of the buttons; the PIN step; the phone apps; a new way to store an answer.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The renewal of the dashboard link is skipped when the tunnel is switched off | group-a-switched-off-tunnel-and-a-plain-yes.md | upgrades/side-effects/a-switched-off-tunnel-and-a-plain-yes.eli16.md |
| When one settings question is open and its owner writes a plain yes, the agent is told that nothing is approved and how the owner can confirm | group-a-switched-off-tunnel-and-a-plain-yes.md | upgrades/side-effects/a-switched-off-tunnel-and-a-plain-yes.eli16.md |
| The button of a project card that asks one yes-or-no question says Yes and needs no note | group-a-switched-off-tunnel-and-a-plain-yes.md | upgrades/side-effects/a-switched-off-tunnel-and-a-plain-yes.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** The skip needs the switch to say off and no address. If the settings do not name the switch, the tunnel counts as on. A plain yes that was meant for something else also carries the note; the note tells the agent to leave the question alone then. With two open questions there is no note, as before. The page knows such a question by the opening words the server writes. After a new wording the button says "Done" again, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The skip for an agent without Telegram stays as it is. The open questions stay on the machine that asked them. Another machine that receives the yes gives no note, as before. The server reads the answer as the confirmation of the owner, exactly as it read "Done".
6. **External surfaces:** The route that renews the dashboard link answers "skipped" where it answered with a failure.; After a plain yes the agent is asked to say that nothing has changed and to repeat the question.; The opened project card says "Yes", and the next step shows the question, the answer and what happens..
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The job, its route and the note to the agent are the same for claude-code, codex-cli, gemini-cli and every other program that runs in a session; the card does not depend on it either.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The switched-off tunnel: without the repair exactly the three planned of the 12 cases of the test file fail; with it all 778 cases of the 34 named files pass (703 unit, 51 integration, 24 end to end), none skipped.
- The plain yes: without the repair exactly the five planned of the 65 cases of the two test files fail; with it all 311 cases of the 21 named files pass (208 unit, 58 integration, 45 end to end), none skipped.
- The button for yes: without the repair exactly the two planned of 26 cases fail; with it all 72 selected files pass (15879 unit, 100 integration, 15 end to end), none skipped.

## 6b. Operator-surface quality

One button of a project card has another word, and one typing step less follows it. No new button.

## 6c. Delight the user

The answer is a word one would say. The pictures show the page code before and after with one made-up project at 390 by 844.

Before: upgrades/side-effects/shots/yes-button/before-390.png
After: upgrades/side-effects/shots/yes-button/after-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the switched-off tunnel, 112 standards, no points, one for the plain yes, 112 standards, four possible points that are answered in its record, one for the button for yes, 112 rules, three advisory notes that are answered in its record; an earlier run found one real weakness, which is repaired.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes):** upgrades/side-effects/shots/yes-button/before-390.png shows the question with the button "Done", upgrades/side-effects/shots/yes-button/after-390.png shows the same card with the button "Yes", and upgrades/side-effects/shots/yes-button/after-next-390.png shows the next step with the question, the answer and what happens.

## Member: A tunnel switched off in the settings is no failure

- **Harm:** a job renews the link to the dashboard in Telegram. If the owner has switched the tunnel off in the settings, there is no such link, on purpose. The job still counted a failure on every run. Seen on 25 December 2026 in the code of the day.
- **Smallest change:** if the settings say off and there is no address, the server answers "skipped" with the reason, as it already does for an agent without Telegram.
- **Left out on purpose:** every real failure: a tunnel that is switched on but absent or without an address, and Telegram that is set up but not running.

### Summary of the change

The route skips when tunnel.enabled is false and no address is there, in the form of the existing skip for an agent without Telegram. Tier 1, the lightest of the review levels: seven lines, undone by a revert.

### Decision-point inventory

One: whether the settings say off and no address is there.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

None known. A tunnel that is on and missing is still a failure.

### 3. Level-of-abstraction fit

Simplest sound route: the route that already knows both the settings and the tunnel.

### Framework generality

No difference: the job and its route are the same for every framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The script of the job already reports "skipped" as a success. If Telegram is set up but not running, that failure still comes first.

### 6. External surfaces

POST /telegram/dashboard-refresh answers 200 with action "skipped" and reason "tunnel-switched-off" where it answered 503. No new route, limit or screen.

### 7. Multi-machine posture

No state. Each machine answers from its own settings.

### 8. Rollback cost

Revert the commit. No data changes.

### Conclusion

A choice of the owner is no longer counted as a failure, and a real failure still is. A made-up Telegram and a made-up tunnel; one case runs the real script of the job against the real route. Nothing was sent.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/integration/telegram-dashboard-edit-rejection.test.ts. A made-up Telegram and a made-up tunnel; one case runs the real script of the job against the real route. Nothing was sent.

### Seen before

- **Searched:** the route, the script of the job, every place that reads the switch, the tests of all three, open pull requests and waiting changes.
- **Found:** the same skip exists for an agent without Telegram. If the settings do not name the switch, the tunnel is on; such an agent keeps its real failure.
- **Same file:** waiting changes touch other places in routes.ts; they are never published beside this one.

### Constitution check

One completed run, 112 standards, no points; nothing to answer.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 75b31e87 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The switch is read as the start of the server reads it: only an explicit "off" is off.
2. A tunnel that is on, absent or without an address stays a failure.
3. The planned red run was accepted: exactly three of the new cases.
4. The change touches routes.ts. It is never open beside another change of that file.
5. The screen carries the tested files, every test that names the address of this route or its job, the tests that quote text around the changed lines, and the folder tests. 598 other tests that name routes.ts run only in the full joined run.

Tier 1. Runtime file: src/server/routes.ts. Test file: tests/integration/telegram-dashboard-edit-rejection.test.ts.

- **Harm removed.** A job renews the link to the dashboard in Telegram. If the owner has switched the tunnel off in the settings, there is no such link, on purpose. The job still counted a failure on every run. Seen on 25 December 2026 in the code of the day.
- **Smallest change.** If the settings say off and there is no address, the server answers "skipped" with the reason, as it already does for an agent without Telegram.
- **Left out on purpose.** Every real failure: a tunnel that is switched on but absent or without an address, and Telegram that is set up but not running.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: none known; the skip needs the switch to say off and no address.
- **Failure.** If the settings do not name the switch, the tunnel counts as on, and a missing one stays a failure.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. Each machine answers from its own settings.
- **External surfaces.** POST /telegram/dashboard-refresh answers 200 with action "skipped" and reason "tunnel-switched-off" where it answered 503. No new route, limit or screen.
- **Rollback.** Revert the commit. No data changes.

### Seen before

- **Searched:** the route, the script of the job, every place that reads the switch, the tests of all three, open pull requests and waiting changes.
- **Found:** the same skip exists for an agent without Telegram. If the settings do not name the switch, the tunnel is on; such an agent keeps its real failure.
- **Same file:** waiting changes touch other places in routes.ts; they are never published beside this one.

### Constitution check

One completed run, 112 standards, no points; nothing to answer.

### Framework generality

No difference: the job and its route are the same for every framework.

## Member: A plain yes to a settings question is explained

- **Harm:** the agent asks in Telegram whether a setting may be changed. Only a yes sent as a reply to that question counts. A person who simply writes "yes" changes nothing, and nobody tells them why. Reported on 13 December 2026.
- **Smallest change:** if exactly one question is open and its owner writes a plain yes, the agent is told so, and that nothing has been approved. It sends the question again and says in one sentence how to confirm.
- **Left out on purpose:** what counts as a yes: still only a reply to the question. A real reply, "yes to all", every other text and every message from another person go the same way as before.

### Summary of the change

profileProposalConversationContext takes the text; for an exact yes without a reply, or with the reply mark of the topic itself, it describes the one open question. Tier 1, the lightest of the review levels: a note in two files, undone by a revert.

### Decision-point inventory

None that approves anything. The note is given only for one open question and its verified owner.

### 1. Over-block

None. Nothing is refused, and the message reaches the agent as before.

### 2. Under-block

A plain yes that was meant for something else now also carries this note; the note tells the agent to leave the question alone then. The words ask a model; they do not enforce it.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that already explains an open question to the agent.

### Framework generality

The note reaches the agent in the same words on claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The repeated question uses the existing limit on such messages. What counts as approval is decided elsewhere and is unchanged.

### 6. External surfaces

A note to the agent beside a plain yes. No route, request format, limit or screen changes.

### 7. Multi-machine posture

No state is added. The open questions stay on the machine that asked them, as before.

### 8. Rollback cost

Revert the commit. No data changes.

### Conclusion

A plain yes still approves nothing, and the agent is now told to say so and how to confirm. Made-up conversations only; one case goes through the real reader of Telegram messages. Nothing was sent. Whether a model then finds good words is only seen after the installation; that look is owed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/profile-proposal-requests.test.ts, tests/e2e/owner-framework-confirm-lifecycle.test.ts. Made-up conversations only; one case goes through the real reader of Telegram messages. Nothing was sent. Whether a model then finds good words is only seen after the installation; that look is owed.

### Seen before

- **Searched:** the way of a message from Telegram to the agent, the store of open questions, every use of the note, the tests of all three, open pull requests and waiting changes.
- **Found:** the note for a real reply exists. In a Telegram topic an ordinary message also carries a reply mark: it points to the opening message of the topic. So looking only for messages without a mark would have missed the reported case. Both forms are covered.
- **Same file:** waiting changes touch other places in server.ts.

### Constitution check

One completed run, 112 standards, four possible points, answered here; the code stays.

- **Why no note when two questions are open (Judgment Within Floors)?** The harm that was reported is a single question. With two open questions a note could point to the wrong one. The agent still gets the message and can ask which one is meant, as before.
- **Why one sentence?** It is a wish in a note to the agent, so that the repeated question stays easy to see. Nothing cuts or refuses a second sentence.
- **What if another machine receives the yes (Always a Multi-Machine Entity)?** The open questions stay on the machine that asked, as before this change. Another machine gives no note, and nothing is approved there either. This change does not make that better or worse.
- **Has a person seen the explanation (Live-User-Channel Proof)?** Not yet. The conclusion said more than was proven and was corrected: the agent is told to explain. The look at a real conversation after the installation is in the list of looks that Claude Builder One owes.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 1c768ae5 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The text is only passed on. The function reads and writes nothing, and the way of a real reply is unchanged.
2. The number of the topic as the reply mark is the right test for an ordinary message, and one case goes through the real reader of Telegram messages. Without this finding the repair would miss the reported case.
3. Two open questions, a yes from before the question and a changed question bring no note.
4. For the record: a plain yes that was meant for something else now also carries this note to the agent, and the note itself tells the agent to leave the question alone then.
5. The planned red run was accepted: exactly five of the new cases.
6. The screen carries the tested files, every test that names the changed functions, the tests that quote text around the changed line in server.ts, and the folder tests. 320 other tests that name server.ts run only in the full joined run.

Tier 1. Runtime file: src/core/handleProfileProposalReply.ts, src/commands/server.ts. Test file: tests/unit/profile-proposal-requests.test.ts, tests/e2e/owner-framework-confirm-lifecycle.test.ts.

- **Harm removed.** The agent asks in Telegram whether a setting may be changed. Only a yes sent as a reply to that question counts. A person who simply writes "yes" changes nothing, and nobody tells them why. Reported on 13 December 2026.
- **Smallest change.** If exactly one question is open and its owner writes a plain yes, the agent is told so, and that nothing has been approved. It sends the question again and says in one sentence how to confirm.
- **Left out on purpose.** What counts as a yes: still only a reply to the question. A real reply, "yes to all", every other text and every message from another person go the same way as before.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a plain yes that was meant for something else now also carries this note to the agent; the note itself tells the agent to leave the question alone then.
- **Failure.** If the owner, the place or the question cannot be read, there is no note, as before.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state is added. The open questions stay on the machine that asked them, as before.
- **External surfaces.** A note to the agent beside a plain yes. No route, request format, limit or screen changes.
- **Rollback.** Revert the commit. No data changes.

### Seen before

- **Searched:** the way of a message from Telegram to the agent, the store of open questions, every use of the note, the tests of all three, open pull requests and waiting changes.
- **Found:** the note for a real reply exists. In a Telegram topic an ordinary message also carries a reply mark: it points to the opening message of the topic. So looking only for messages without a mark would have missed the reported case. Both forms are covered.
- **Same file:** waiting changes touch other places in server.ts.

### Constitution check

One completed run, 112 standards, four possible points, answered here; the code stays.

- **Why no note when two questions are open (Judgment Within Floors)?** The harm that was reported is a single question. With two open questions a note could point to the wrong one. The agent still gets the message and can ask which one is meant, as before.
- **Why one sentence?** It is a wish in a note to the agent, so that the repeated question stays easy to see. Nothing cuts or refuses a second sentence.
- **What if another machine receives the yes (Always a Multi-Machine Entity)?** The open questions stay on the machine that asked, as before this change. Another machine gives no note, and nothing is approved there either. This change does not make that better or worse.
- **Has a person seen the explanation (Live-User-Channel Proof)?** Not yet. The conclusion said more than was proven and was corrected: the agent is told to explain. The look at a real conversation after the installation is in the list of looks that Claude Builder One owes.

### Framework generality

The note reaches the agent in the same words on claude-code, codex-cli and gemini-cli.

## Member: A yes-or-no question on a card is answered with Yes

### Three questions

1. **Harm removed, and how often:** on 25 December 2026 three project cards asked the owner a yes-or-no question, and the only button for yes said "Done" and then asked what was done.
2. **Smallest change:** on these cards the same button says "Yes" and carries the note "Yes" itself. No server code, no new action.
3. **Left out on purpose:** other cards, the order and look of the buttons, the PIN step, the phone apps, and any new way to store an answer.

### What changes

- `dashboard/console/work-model.js`: one small function says whether a card has exactly one item for the owner and asks it as a yes-or-no question; the button's word, the summary before the PIN and the PIN line use it.
- `dashboard/console/work.js`: a tap on "Yes" goes straight to the summary, without the note step.

### 1. Over-block

Nothing is refused. A project question worded in another way keeps "Done" and its note, as before.

### 2. Under-block

The function counts the items that need the owner's judgment in the card's own checklist and wants exactly one, with every item's state known. It also reads the opening words that the server writes ("Is this true?" or "Do you"). If either does not hold, for example after a new wording, the button says "Done" as before; nothing is lost.

### 3. Level-of-abstraction fit

The change sits where the button words and the summary are already made.

### 4. Signal vs authority compliance

Only the owner's tap with the PIN answers (docs/signal-vs-authority.md). The request to the server is the same as for "Done", with the note "Yes".

### 4b. Judgment-point check

No decision is made in code. A card that covers more than one open item keeps "Done", so one "Yes" never answers an item the owner does not see.

### 5. Interactions

- The server reads the close as the owner's confirmation, exactly as it read "Done".
- "Not yet", "Not important", "Put on hold" and "Remove for good" are unchanged.
- "Reopen" brings the question back, as before.

### 6. External surfaces

The opened project card in the console. No route changes.

### 6b. Operator-surface quality

1. **Leads with the primary action?** Yes: the answers stand under the question, and their words answer it.
2. **Zero raw internals as primary content?** Yes.
3. **Destructive actions de-emphasized?** Unchanged: "Remove for good" stays small and below.
4. **Plain language and phone width?** Yes, looked at in 390 by 844.

### 6c. Delight the user

One step less, and the answer is a word one would say. The pictures show the page code before and after this change at 390 by 844 in Chromium with one made-up project. They are not a live dashboard or a physical phone.

- Before: upgrades/side-effects/shots/yes-button/before-390.png
- After: upgrades/side-effects/shots/yes-button/after-390.png
- After, the next step: upgrades/side-effects/shots/yes-button/after-next-390.png

### Self-action
unbounded-self-action: no loop, timer or message. One tap sends one request.

### Simplest robust route
simplestRobustRoute: this is it: the existing button and request, with the right word. A new answer in the server's store would need a new record and a migration.

### 7. Multi-machine posture
Unified: the page is the same on every machine and the answer is stored and replicated as before.

### Team posture
The question belongs to the owner, as before.

### 8. Rollback cost
Revert the commit. The button says "Done" again; answers already given stay valid.

### Seen before

- **Searched:** the card buttons, the words of the project question, and the open and landed changes on these cards
- **Found:** #5113 made the question plain and #5114 gave the owner "Not yet"
- **Differs:** both left the word for yes and the step after it as they were

### Constitution check

One completed run on the final text, 112 rules, 3 advisory notes. A run on an earlier text found one real weakness, which is repaired: the page read the number of open items from the question's wording; now it counts them in the card's own checklist.

- Intelligence Infers, Keywords Only Guard: the question is known by its opening words. These words are not free text: the server writes them itself, from a statement about the owner or as "Is this true?", so yes or no always answers them. An unknown wording keeps "Done", as before.
- Judgment Within Floors: a card with two open items keeps "Done". That is on purpose, because the question names only the first item. Nothing is refused.
- The Owner Needs Only a Phone and a Face or Fingerprint: the PIN step was there before and is not touched. This change takes one typing step away.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Its answer is recorded in the pull request's description. The review covers the code and the three pictures before-390.png, after-390.png and after-next-390.png.
