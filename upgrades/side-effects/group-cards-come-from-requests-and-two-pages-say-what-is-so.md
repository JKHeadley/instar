# Side-Effects Review — Group: cards come from requests, and two pages say only what is so

**Version / slug:** `group-cards-come-from-requests-and-two-pages-say-what-is-so`

**Change class:** correction — corrects: observed: between 18 and 25 December 2026 every promise recorded in a conversation on one installation became a card on the Work Board, although none named a message of a person; on 25 December 2026, in a trial with simulated answers, a tick or a conversation chosen while a save was running stood under "Saved." without having been sent, and a form opened again within a second was closed with its new tick; on 25 December 2026, in a trial with made-up answers, the page said "No machine is signed up for restarts yet" while a machine had not answered, and above a card that said it could not tell — surface: the Work Board gets a new card only for a promise that answers a message or sends something outside and the form "Message footer" on the page "Messages to you" and the first line of the page "Machine care"

1. **Harm, one per member:** (1) Between 18 and 25 December 2026 every promise recorded in a conversation on one installation became a card, and none of them names the message it answers. So the Work Board cannot tell a request of a person from the own work of the agent, and cards that nobody started piled up. (2) The form "Message footer" can say "Saved." about something it never sent. If a person ticks "Which model" or chooses a conversation while a save is running, the new choice stands under "Saved.", the form closes, and the choice is gone. The timer that closes the form a second after a save also closes a form that was opened since. Found by a trial on 25 December 2026; nobody has reported it. (3) The page "Machine care" shows which machines are signed up for a weekly restart. Its largest line says "No machine is signed up for restarts yet" also when a machine did not answer, and even above a card that cannot tell. With one machine signed up and one silent it says "1 machine is signed up", as if that were all. Found by a trial on 25 December 2026; nobody has reported it.
2. **Smallest change:** (1) A promise that names no message gets no card. If a person wrote in that conversation in the last seven days, recording refuses such a promise once and names the newest message; the session sends it again with that number, or as its own work. (2) The choices in the form are locked from the press of Save until the form closes or the save fails, and the timer closes only its own form. (3) When an answer is missing, the first line says so: "I can’t tell whether any machine is signed up for restarts", or "At least 1 machine is signed up".
3. **Left out:** (1) assigning the newest message without asking, because the message of the owner on a card counts as the yes of the owner. Cards that exist stay as they are. Slack has no reader that could name a message; there the answer says that no card was made. (2) the request, the check that nobody else changed the settings meanwhile, the PIN step, the words, the second before the form closes, and the server. (3) every card with its sentence and its buttons, the lines about silent machines, the words when every machine answered, the page for a failed reading, and the server.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A promise that names no message is asked about once and gets no card by itself | group-cards-come-from-requests-and-two-pages-say-what-is-so.md | upgrades/side-effects/cards-come-from-requests-and-two-pages-say-what-is-so.eli16.md |
| The choices are locked while a save runs, and the timer closes only its own form | group-cards-come-from-requests-and-two-pages-say-what-is-so.md | upgrades/side-effects/cards-come-from-requests-and-two-pages-say-what-is-so.eli16.md |
| With an answer missing the first line says that it cannot tell, or "At least 1 machine" | group-cards-come-from-requests-and-two-pages-say-what-is-so.md | upgrades/side-effects/cards-come-from-requests-and-two-pages-say-what-is-so.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A promise without a number is refused once when a person wrote in that conversation in the last seven days. A caller that ignores the answer loses that record, as it already does without a follow-through choice; the answer says so and gives both ways on.
2. **Under-block:** A session can call a request its own work, or name a message that the promise does not answer. The guide forbids both, and the card shows the quoted message.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The sweep skips these promises for good, and delivering one makes no card either. A promise from the own conversation of a card links to that card as before. While a machine that writes cards runs an older version, it still makes such cards.
6. **External surfaces:** `POST /commitments` has one new refusal, `request-message-needed`, and one new field, `ownWork`. The refusal shows up to 200 characters of the newest message to a caller that already holds the token of the server and can read that conversation; a message with a secret, a forwarded one or one that is too long is named without its text; during a save the choices of the form "Message footer" are greyed, like its Save button; two new forms of the first line of the page "Machine care".
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No data migration. The guide for the agents is part of the reference files that every update writes anew. Promises recorded without a card stay without one after a revert.

## Framework generality

The rule for cards stands in the server and is the same for promises of claude-code, codex-cli and gemini-cli sessions; the form and the page do not depend on the program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The cards from promises: without the change 6 cases fail, the 5 planned ones (3 unit, 1 integration, 1 end to end) and one that follows from them, because the unwanted card of the case before is counted. With it, joined with main, all cases pass (1479 unit in 54 files, 398 integration in 35, 216 end to end in 24), none skipped.
- The form "Message footer": without the repair 3 of 8 cases of the test file pass and exactly the five planned ones fail; with it all 21 cases of the 3 named files pass (16 unit, 5 integration), none skipped.
- The page "Machine care": without the repair 19 of 23 cases of the test file pass and exactly the four planned ones fail; with it all 38 cases of the 3 named files pass (23 unit, 5 integration, 10 end to end), none skipped.

## 6b. Operator-surface quality

The choices of one form are greyed while it saves, and one page has two new forms of its first line. No new button.

## 6c. Delight the user

A form says "Saved." only about what was sent, and a first line says only what the machines answered. The pictures show both with made-up data at 390 pixels width.

Before: upgrades/side-effects/shots/footer-save/before-390.png
After: upgrades/side-effects/shots/footer-save/after-390.png
Before: upgrades/side-effects/shots/footer-save/before-conversation-390.png
After: upgrades/side-effects/shots/footer-save/after-conversation-390.png
Before: upgrades/side-effects/shots/care-headline/before-390.png
After: upgrades/side-effects/shots/care-headline/after-390.png
Before: upgrades/side-effects/shots/care-headline/before-one-390.png
After: upgrades/side-effects/shots/care-headline/after-one-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A promise without a message gets a final reason and is not looked at again.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: three for the cards from promises, one for the form "Message footer", one for the page "Machine care".

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes):** upgrades/side-effects/shots/footer-save/before-390.png shows "Saved." under a tick at "Which model" that was not sent, upgrades/side-effects/shots/footer-save/after-390.png shows the same moment with the tick as it was sent and all choices greyed; upgrades/side-effects/shots/footer-save/before-conversation-390.png and upgrades/side-effects/shots/footer-save/after-conversation-390.png show the same for the choice of a conversation; upgrades/side-effects/shots/care-headline/before-390.png and upgrades/side-effects/shots/care-headline/before-one-390.png show a first line that counts a silent machine as not signed up, upgrades/side-effects/shots/care-headline/after-390.png says that it cannot tell and upgrades/side-effects/shots/care-headline/after-one-390.png says "At least 1 machine is signed up".

## Member: Only a promise that answers a message gets a card

### Summary of the change

Harm. 107 promises recorded in a conversation on one machine between December 18 and 25 became 107 cards, and none of them names the message it answers. So the Work Board cannot tell a request of a person from the own work of the agent, and cards that nobody started piled up.
Smallest change. A promise that names no message gets no card. If a person wrote in that conversation in the last seven days, recording refuses such a promise once and names the newest message; the session sends it again with that number, or as its own work.
Left out. Assigning the newest message without asking, because the message of the owner on a card counts as the owner's yes. Cards that exist stay as they are. Slack has no reader that could name a message; there the answer says that no card was made.

### Decision-point inventory

One new decision: whether a promise gets a card. It is a fixed check of two recorded fields, the message number and the outward mark. No model call. Whether a promise answers a message is decided by the session that made it; the server only asks and names the newest message.

### 1. Over-block

A promise without a number is refused once when a person wrote in that conversation in the last seven days. A caller that ignores the answer 400 loses that record, as it already does without a follow-through choice. The answer says that nothing was recorded and gives both ways on. The only caller in the repository that is no session, scripts/stall-matrix-live-check.mjs, names no conversation and is never asked.

### 1b. Simplest robust route

Ask when the promise is recorded, because only the session knows the reason. Keep.
Take the newest message without asking. Cut: a wrong one would be a yes that nobody gave.
Only mention the missing number in the answer. Cut: in a week nobody sent the number although the guide asks for it, so real requests would lose their card.
Remove the old cards here. Cut: the change before this one does that.

### 2. Under-block

A session can call a request its own work, or name a message that the promise does not answer. The guide forbids both, and the card shows the quoted message. A message older than seven days is not named; the answer still says that no card was made.

### 3. Level-of-abstraction fit

The rule stands in the request gate, which every path to a card uses: recording, the sweep and delivery. The route asks the gate and has no rule of its own.

### Framework generality

The change is framework-agnostic. It launches and addresses no session.

### 4. Signal and authority

The server names a message and never assigns it. The proof who wrote a message is unchanged. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment by a model.

### 5. Interactions

The sweep skips these promises for good, because the reason is final. Delivering such a promise makes no card either. A promise from a card's own conversation links to that card as before. Follow-up times and reminders do not depend on a card and stay.
The number of new agent cards per day falls sharply on the first day. That is this change.

### 6. External surfaces

POST /commitments has one new refusal, request-message-needed, one new field, ownWork, and names no-request-message when it makes no card. The refusal shows up to 200 characters of the newest message to a caller that already holds the server token and can read that conversation. A message with a secret, a forwarded one or one that is too long is named without its text.

### 7. Multi-machine posture

The machine that records asks. The machine that writes cards checks the same rule for promises of the others. While that machine runs an older version it still makes such cards, as today.

### 8. Rollback cost

Revert the commit. Promises recorded without a card then keep their final reason and stay without one; nothing else is stored.

### Installed agents

The change is in the server program and works after the next update. The guide for the agents is part of the reference files that every update writes anew.

### Conclusion

Tier 1. One rule in an existing gate and one question in an existing route, reversible with one revert.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, enforcement existing: the change only removes writes. A promise without a message is checked once, gets a final reason and is not looked at again.

### Evidence pointers

tests/unit/agent-work-cards-gate.test.ts holds four new cases for the rule and for the message that is named. tests/integration/agent-work-cards-routes.test.ts holds the question, both answers and the case without a recent message. tests/e2e/agent-work-cards-alive.test.ts asks the real server with its own wiring.
One older setup changed on purpose: the promises in the cases on finished cards now name a message, because otherwise they would have no card.

### Seen before

- **Searched:** the request gate, the route that records promises, their tests, and recent changes on these files.
- **Found:** #5171, #5114, #5098, #4575 and #4477 touch these files. None limits which promises become cards.
- **Differs:** the first version made a card of every promise in a conversation and asked for the number only in the guide.

### Constitution check

The change serves the standard Close the Loop: what a person asked for must stay visible until it is done, and it is hidden among work nobody asked for.
One run on this record on December 25, completed, 112 rules, three possible violations. No code was changed.

- **Structure decides alone only on an exact match.** The check is exact: the number is there or it is not. The server does not decide whether a promise answers a message; it asks the session, which still holds the text. An ignored answer loses the record. The same is true today for a promise without a follow-through choice, and the answer says that nothing was recorded.
- **Cross-machine coherence.** While machines run different versions, one with the older version may still make such a card. That is the behaviour of today, it adds nothing wrong, and it ends with the update.
- **Judgment within floors.** Seven days and 200 characters limit only which message is named and how much of it is quoted. An older message can still be sent as the number and gets its card; the full text goes on the card.

### Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations), who did not write the change

**Verdict:** PASS on the code, by reading (9ef5dc18 on 34c2ff81). The reviewer confirmed the order of the messages in both sources, the delivery of a promise without a card, the cost of the lookup and the refusal. Noted without a change: an app message without a known device counts as a person's and is named without its text, at worst one extra question. No type check or test by the reviewer.

## Member: The form "Message footer" says "Saved." only about what was sent

- **Harm:** the form "Message footer" can say "Saved." about something it never sent. If a person ticks "Which model" or chooses a conversation while a save is running, the new choice stands under "Saved.", the form closes, and the choice is gone. The timer that closes the form a second after a save also closes a form that was opened since, with whatever was changed in it. All three reproduced on 25 December 2026 in Chrome on the shipped page with simulated answers; no person has reported it.
- **Smallest change:** the choices in the form are locked from the press of Save until the form closes or the save fails, and the timer closes only its own form.
- **Left out on purpose:** the request, the check that nobody else changed the settings meanwhile, the PIN step, the words, the second before the form closes, and the server.

### Summary of the change

In openSettings of dashboard/console/messages.js the choice of conversation and the four ticks are disabled together with the Save button, and enabled again if the save fails. The timer after a save closes the form only if it is still in the page; the page behind is read again either way. Tier 1.

### Decision-point inventory

None. What may be saved is decided by the server, by its own check of the last known settings.

### 1. Over-block

For the time of one save, a person cannot change the next choice. That is meant: the settings are saved as one set.

### 2. Under-block

If the form is closed while a save runs, the save goes on, and its result is seen on the page behind.

### 3. Level-of-abstraction fit

Simplest sound route: the form, because only it knows what it has sent and whether it is still open.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The form decides what is shown under a message, whichever framework wrote it.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

If the save needs the PIN, the PIN form takes the place of this one, as it did; the save then goes on with the choices that were sent.

### 6. External surfaces

No new text. During a save the four ticks and the choice of conversation are greyed, like the Save button. No new route and no new stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. Save stays right under the choices it saves.
2. **Zero raw internals as primary content?** Yes. Every choice is in words.
3. **Destructive actions de-emphasized?** There are none.
4. **Plain language and phone width?** No new text; the pictures are at phone width.

### 6c. Delight the user (Delight the User standard)

"Saved." now always speaks of what is on screen. The pictures show the shipped page code with made-up conversations and simulated answers at 390 by 844 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

"Which model" pressed while the save was running, after the answer.

Before: upgrades/side-effects/shots/footer-save/before-390.png

![Before](shots/footer-save/before-390.png)

After: upgrades/side-effects/shots/footer-save/after-390.png

![After](shots/footer-save/after-390.png)

A conversation chosen while the default for every conversation was being saved, after the answer.

Before: upgrades/side-effects/shots/footer-save/before-conversation-390.png

![Before, conversation](shots/footer-save/before-conversation-390.png)

After: upgrades/side-effects/shots/footer-save/after-conversation-390.png

![After, conversation](shots/footer-save/after-conversation-390.png)

### 7. Multi-machine posture

No new state. The settings are stored by the server as they were; the lock lives in the open form only.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

"Saved." stands only beside what was sent, and the timer closes only its own form. In Chrome on 25 December 2026, on the shipped page with made-up conversations and simulated answers, "Saved." stood beside a tick and beside a conversation that had not been sent, and a form opened again was closed after a second. With the change "Saved." stands beside exactly what was sent, and the form opened again stays open with its tick.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The change adds nothing that repeats and nothing that is sent by itself.

### Evidence pointers

tests/unit/console-footer-save.test.ts (new). In Chrome on 25 December 2026, on the shipped page with made-up conversations and simulated answers, "Saved." stood beside a tick and beside a conversation that had not been sent, and a form opened again was closed after a second. With the change "Saved." stands beside exactly what was sent, and the form opened again stays open with its tick.

### Seen before

- **Searched:** the page, its model, its tests, open changes and changes not yet landed in the same file.
- **Found:** only the Save button was locked during a save. The four ticks and the choice of conversation stayed open.
- **Differs:** three other forms have the same kind of closing timer; they are a change of their own.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Live-User-Channel Proof Before Done.** Right as a limit of the evidence, and the record says so: the pictures show the shipped page code with made-up answers. This change is not called done by this record. It gets one look at the real form after it is installed. That look changes and saves nothing, because the form belongs to real messages.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at the head of the repair and opened all four pictures.

**Verdict:** pass on the code and the pictures, by reading. The choices are locked from the press of Save, and a failure unlocks everything. The way with a PIN was followed too: the PIN form replaces this one, so the timer finds its own form gone, closes nothing and still reads the page again.

**Pictures:** Ladder Operations opened upgrades/side-effects/shots/footer-save/before-390.png, upgrades/side-effects/shots/footer-save/after-390.png, upgrades/side-effects/shots/footer-save/before-conversation-390.png and upgrades/side-effects/shots/footer-save/after-conversation-390.png. Before, "Saved." stands beside "Which model" and beside "Example garden", neither of which was sent; after, both stay as sent and look locked.

Tier 1. Runtime file: dashboard/console/messages.js. Test file: tests/unit/console-footer-save.test.ts (new).

- **Harm removed.** The form "Message footer" can say "Saved." about something it never sent. If a person ticks "Which model" or chooses a conversation while a save is running, the new choice stands under "Saved.", the form closes, and the choice is gone. The timer that closes the form a second after a save also closes a form that was opened since, with whatever was changed in it. All three reproduced on 25 December 2026 in Chrome on the shipped page with simulated answers; no person has reported it.
- **Smallest change.** The choices in the form are locked from the press of Save until the form closes or the save fails, and the timer closes only its own form.
- **Left out on purpose.** The request, the check that nobody else changed the settings meanwhile, the PIN step, the words, the second before the form closes, and the server.
- **Over-block and under-block.** None. The lock ends by itself when the save fails; the form can be closed at any time.
- **Failure.** A failed save is said in the same words, and every choice opens again with its value. If somebody else changed the settings meanwhile, the form says so, as it did.
- **Does the server wait?** The choices wait for one answer of the server. The close button stays usable all the time.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. The settings are stored by the server as they were; the lock lives in the open form only.
- **External surfaces.** No new text. During a save the four ticks and the choice of conversation are greyed, like the Save button. No new route and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the page, its model, its tests, open changes and changes not yet landed in the same file.
- **Found:** only the Save button was locked during a save. The four ticks and the choice of conversation stayed open.
- **Differs:** three other forms have the same kind of closing timer; they are a change of their own.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Live-User-Channel Proof Before Done.** Right as a limit of the evidence, and the record says so: the pictures show the shipped page code with made-up answers. This change is not called done by this record. It gets one look at the real form after it is installed. That look changes and saves nothing, because the form belongs to real messages.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The form decides what is shown under a message, whichever framework wrote it.

## Member: "Machine care" claims no more than the machines answered

- **Harm:** the page "Machine care" shows which machines are signed up for a weekly restart. Its largest line says "No machine is signed up for restarts yet" also when a machine did not answer, and even above a card that says "I can’t tell whether this machine is signed up." With one machine signed up and one silent it says "1 machine is signed up", as if that were all. Reproduced on 25 December 2026 in Chrome on the shipped page with made-up answers; no person has reported it.
- **Smallest change:** when an answer is missing, the first line says so: "I can’t tell whether any machine is signed up for restarts", or "At least 1 machine is signed up".
- **Left out on purpose:** every card with its sentence and its buttons, the lines about silent machines, the words when every machine answered, the page for a failed reading, and the server.

### Summary of the change

In buildMachineCarePage of dashboard/console/machine-care-model.js the first line looks for gaps: a machine that did not answer, or a card that can’t tell. Every card row carries one more field that says whether its answer is known. A machine that answers that care is not turned on, or whose care is switched off, is no gap, because nothing restarts there. Tier 1.

### Decision-point inventory

None. Which machine is signed up is decided on that machine and does not change.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The first line does not name the silent machine; the note under the cards does, as it did.

### 3. Level-of-abstraction fit

Simplest sound route: the model of the page, where the first line is made.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page is about restarts of a machine, whichever framework runs on it.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The buttons depend on the card of this machine alone, and a silent machine does not change them.

### 6. External surfaces

Two new forms of the first line: "I can’t tell whether any machine is signed up for restarts" and "At least 1 machine is signed up". No new route and no new stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** The page leads with its answer, and the buttons stay on the card of this machine.
2. **Zero raw internals as primary content?** Yes. One plain sentence.
3. **Destructive actions de-emphasized?** Unchanged; "Turn off" still asks first.
4. **Plain language and phone width?** The longest new line takes three lines at phone width and nothing is cut off.

### 6c. Delight the user (Delight the User standard)

The first line and the cards now say the same thing. The pictures show the shipped page code with made-up answers at 390 by 844 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

This machine can’t tell, and another one is silent.

Before: upgrades/side-effects/shots/care-headline/before-390.png

![Before](shots/care-headline/before-390.png)

After: upgrades/side-effects/shots/care-headline/after-390.png

![After](shots/care-headline/after-390.png)

One machine signed up, another one silent.

Before: upgrades/side-effects/shots/care-headline/before-one-390.png

![Before, one signed up](shots/care-headline/before-one-390.png)

After: upgrades/side-effects/shots/care-headline/after-one-390.png

![After, one signed up](shots/care-headline/after-one-390.png)

### 7. Multi-machine posture

No new state. This is about several machines: a machine that does not answer is now a gap in the first line, not a no.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The first line claims no more than the answers that came in. In Chrome on 25 December 2026, on the shipped page with made-up answers, the first line claimed "No machine is signed up" in all three tried cases in which an answer was missing and none was known to be signed up, and "1 machine is signed up" beside a silent one. With the change it says that it can’t tell, and "At least 1 machine". With every answer the words are the same before and after.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The change adds nothing that repeats and nothing that is sent by itself.

### Evidence pointers

tests/unit/console-machine-care.test.ts. In Chrome on 25 December 2026, on the shipped page with made-up answers, the first line claimed "No machine is signed up" in all three tried cases in which an answer was missing and none was known to be signed up, and "1 machine is signed up" beside a silent one. With the change it says that it can’t tell, and "At least 1 machine". With every answer the words are the same before and after.

### Seen before

- **Searched:** the page, its model, its tests, open changes and changes not yet landed in the same file.
- **Found:** the cards and the notes already say when something is not known. Only the first line did not follow.
- **Differs:** the page "Who can reach me" had the same kind of first line; it has a change of its own.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Live-User-Channel Proof Before Done.** Right as a limit of the evidence, and the record says so: the pictures show the shipped page code with made-up answers. This change is not called done by this record. It gets one look at the real page after it is installed. With every machine answering, that look shows the old words; the new ones can be seen there only while an answer is missing, and no machine is made silent for it.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at the head of the repair and opened all four pictures.

**Verdict:** pass on the code and the pictures, by reading. Only the first line and one new field change. A card that says "I can’t tell" and a silent machine are gaps; "not turned on there" and "switched off here" are answers; a machine with an older version counts as a gap, which is right. Cards and buttons are unchanged.

**Pictures:** Ladder Operations opened upgrades/side-effects/shots/care-headline/before-390.png, upgrades/side-effects/shots/care-headline/after-390.png, upgrades/side-effects/shots/care-headline/before-one-390.png and upgrades/side-effects/shots/care-headline/after-one-390.png. Before, "No machine is signed up for restarts yet" stands above a card that can’t tell; after, the first line can’t tell either, and "1 machine" becomes "At least 1 machine" with one silent.

Tier 1. Runtime file: dashboard/console/machine-care-model.js. Test file: tests/unit/console-machine-care.test.ts.

- **Harm removed.** The page "Machine care" shows which machines are signed up for a weekly restart. Its largest line says "No machine is signed up for restarts yet" also when a machine did not answer, and even above a card that says "I can’t tell whether this machine is signed up." With one machine signed up and one silent it says "1 machine is signed up", as if that were all. Reproduced on 25 December 2026 in Chrome on the shipped page with made-up answers; no person has reported it.
- **Smallest change.** When an answer is missing, the first line says so: "I can’t tell whether any machine is signed up for restarts", or "At least 1 machine is signed up".
- **Left out on purpose.** Every card with its sentence and its buttons, the lines about silent machines, the words when every machine answered, the page for a failed reading, and the server.
- **Over-block and under-block.** None. The page shows a sentence and decides nothing.
- **Failure.** If the whole reading fails, the page says that it can’t tell, as it did.
- **Does the server wait?** None. The page asks and waits as it did.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. This is about several machines: a machine that does not answer is now a gap in the first line, not a no.
- **External surfaces.** Two new forms of the first line: "I can’t tell whether any machine is signed up for restarts" and "At least 1 machine is signed up". No new route and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the page, its model, its tests, open changes and changes not yet landed in the same file.
- **Found:** the cards and the notes already say when something is not known. Only the first line did not follow.
- **Differs:** the page "Who can reach me" had the same kind of first line; it has a change of its own.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Live-User-Channel Proof Before Done.** Right as a limit of the evidence, and the record says so: the pictures show the shipped page code with made-up answers. This change is not called done by this record. It gets one look at the real page after it is installed. With every machine answering, that look shows the old words; the new ones can be seen there only while an answer is missing, and no machine is made silent for it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page is about restarts of a machine, whichever framework runs on it.
