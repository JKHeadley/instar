# Side-Effects Review — Group: switch the engine of an own conversation, and say when nothing moves

**Version / slug:** `group-own-switch-and-honest-feedback-line`

**Change class:** correction — corrects: observed: an agent-only conversation could not switch engines until a person wrote there; the Development page says that nothing needs you and that feedback is being sorted and fixed on its own while many problems wait and no repair runs — surface: the switch of the engine or model of a conversation in which only the agent and its owner wrote and the line and the sentence of the Feedback part of the Development page

1. **Harm, one per member:** (1) The agent had to ask its owner to write in a conversation only to make a switch of the engine possible. (2) Whoever opens the Development page reads that all is well, although problems wait and nobody repairs them. They look again and again and never learn from the page that it stands still.
2. **Smallest change:** (1) The agent may switch the engine or model when nobody but the owner ever wrote there, no message of the owner waits, nobody else chose the engine, and the target has room. A refusal says what is missing. LIVE: with the installation. (2) When problems wait and no repair runs, the line and the sentence say so, with the time of the last sorting. The page already reads these numbers. The three lines no longer repeat the name that stands right before them. LIVE: with the installation.
3. **Left out:** (1) No order to move work, no reading of a message of the owner as an order, no change of the thinking mode or effort, and no change of a model the owner ordered. (2) A better order of the whole part, how many problems were finished this week, and new reports that nobody has sorted. They come as a change of their own.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The agent can switch the engine of a conversation of its own | group-own-switch-and-honest-feedback-line.md | upgrades/side-effects/own-switch-and-honest-feedback-line.eli16.md |
| The Development page says when feedback waits and nothing moves | group-own-switch-and-honest-feedback-line.md | upgrades/side-effects/own-switch-and-honest-feedback-line.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is a small repair of its own, and no file is shared, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the engine switch a revert is enough. For the feedback line a revert is enough.

## Side-effects questions

1. **Over-block:** A conversation whose log was cut at the beginning stays refused, although perhaps only the agent wrote there. The line also says that nothing runs in the short time between two repairs.
2. **Under-block:** A short answer such as "on it" counts as an answer to the owner, because the server cannot judge whether a request is finished. New reports that nobody has sorted yet do not make the line speak up.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The agent may now set the engine and model where only it and the owner wrote and nobody else chose; an engine of the owner stays. The feedback line starts no repair and gives no right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The rule for the switch uses the decision that already exists on who chose a setting. It only writes sentences from numbers the page already has.
6. **External surfaces:** No page changes; a refused switch tells the agent what is missing; The Feedback line on the Development page tells when nothing is moving.
7. **Multi-machine posture:** The rule for the switch reads the record of the computer that answers; if the beginning of the log is missing there, the switch is refused. The feedback line shows the numbers of the machine that serves the page, as before.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the older, narrower rule for the switch holds again; a switched conversation can be switched back in one step. After a revert the page shows the old sentence; nothing is stored.

## Framework generality

The rule for the switch holds for every engine and in both directions. The feedback line is the same for every agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The 134 named files with 19035 cases pass, the three changed test files among them. They cover both directions, another person, an unknown writer, a waiting message of the owner, an engine chosen by a person, a target without room and a log without its beginning.
- Without the change exactly the nine planned cases of the two test files fail. With it all 343 cases of the ten named files pass, none skipped.

## 6b. Operator-surface quality

No page for the switch changes. One line and one sentence of the Development page change.

## 6c. Delight the user

The agent helps itself when an engine is full, and the Development page says when nothing moves.

The pictures come from a real browser with invented content.

The Feedback part of the Development page with problems that wait, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/the-feedback-line-says-when-nothing-moves/before-390.png
- After: upgrades/side-effects/shots/the-feedback-line-says-when-nothing-moves/after-390.png

- Before: upgrades/side-effects/shots/the-feedback-line-says-when-nothing-moves/before-1280.png
- After: upgrades/side-effects/shots/the-feedback-line-says-when-nothing-moves/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer or job is added. The rule for the switch reads records that are there and answers at once; it has no timer and no retry. The feedback line gets no timer and no retry.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The agent can switch the engine of a conversation of its own: 2026-12-28 #5529 "An agent sets the model and thinking of its own worker conversations"; 2026-12-27 #5434 "A worker conversation may leave a full Codex without a new question"; 2026-12-28 #5539 "A model the owner ordered away can be replaced where only the agent writes".
  - The Development page says when feedback waits and nothing moves: 2026-12-26 #5374 "Finished feedback work leaves the queue"; 2026-12-25 #5239 "The sheet of a machine lists every part it counts"; 2026-12-25 #5208 "Group: the feedback retry says how many reports arrived".
- **Differs:** The earlier rule let such a conversation only leave a full engine; now one rule holds for both directions. The numbers stood on the page already; now the line says what they mean.

## Constitution check

Checked for each change by 30 December 2026 (one check for the engine switch; one check for the feedback line), every run completed; every point is answered in the member's record: One completed check for the engine switch with seven points, all answered in its record, One completed check for the feedback line with one point, settled by a look at the page before and after at phone width.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/the-feedback-line-says-when-nothing-moves/before-390.png, upgrades/side-effects/shots/the-feedback-line-says-when-nothing-moves/after-390.png, upgrades/side-effects/shots/the-feedback-line-says-when-nothing-moves/before-1280.png, upgrades/side-effects/shots/the-feedback-line-says-when-nothing-moves/after-1280.png. Before, the line says "Feedback: nothing needs you, 0 to sort" and the sentence that feedback is being fixed on its own, while twelve problems wait. Now the line says "12 waiting, no repair running, last sorted 4 d ago", and the sentence says the same in full. At 390 points the end of the line is cut and stands in full below. The entries are invented.

## Member: The agent can switch the engine of a conversation of its own

- **Harm:** An agent had to ask its owner to write in a conversation just to make an engine switch possible.
- **Smallest change:** Allow the agent to switch engine or model when nobody but the owner ever wrote, no owner message waits, nobody else chose the engine, and the target has room.
- **Left out on purpose:** No order to move work, no reading of an owner message as an order, no change to thinking mode or effort, and no change to owner-ordered model protections.

### Summary of the change

The rule permits guarded engine and model switches for eligible agent-only conversations.

### Decision-point inventory

A message of the owner counts as his only when his verified number stands in the log row. A mark that proves nobody, such as the general access token, does not count as a choice made by an agent.

### 1. Over-block

A conversation whose log was cut at the beginning stays refused, although perhaps only the agent ever wrote there. The refusal says that the log is incomplete.

### 2. Under-block

A conversation with uncertain ownership, an unanswered owner message or unknown target capacity stays refused.

### 3. Level-of-abstraction fit

Simplest sound route: The rule stays in the one place that decides about conversations in which only the agent writes. Every way of changing a setting already passes through it.

### Framework generality

The rule checks the conversation record, ownership, engine choice and target capacity before allowing a switch.

### 4. Signal and authority

The agent may now change engine and model where only it and the owner wrote and nobody else chose the engine. A choice the owner made stays, and a message of the owner is never read as an order to switch. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model decides. The rule reads the log, the record of who chose the engine and the measured room of the target.

### 5. Interactions

Engine and model switches use the same ownership, unanswered-message, engine-choice and capacity checks in both directions.

### 6. External surfaces

The refusal text an agent receives when it asks for a switch, and the kept record of the request, which names the settings asked for and never a message text.

### 7. Multi-machine posture

The rule reads the conversation record of the computer that answers the request. A message written on a computer that is switched off is not seen until that record arrives here. If the beginning of the log is missing, the switch is refused.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The change opens only the previously refused agent-only cases and preserves existing refusal reasons. The run covered 19035 cases in 134 named files, including the three changed test files.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One answer for each request. Nothing is repeated and no timer is started.

### Evidence pointers

tests/integration/standing-engine-rule-real-parts.test.ts, tests/unit/standing-engine-rule.test.ts, tests/unit/telegram-standing-rule-log.test.ts. The run covered 19035 cases in 134 named files, including the three changed test files.

### Seen before

- **Searched:** the rule for conversations in which only the agent writes, the shared write path for conversation settings, the message log reader and the earlier changes that decide who chose a setting.
- **Found:** the rule allowed such a conversation only to leave a full Codex. A switch to Codex was refused, whatever the log said, and the refusal did not say what was missing.
- **Changed:** one rule for both directions, for engine and model. It reuses the existing decision on who chose a setting.

### Constitution check

The constitution check was run on 30 December 2026 against 113 standards and named seven possible points. All are answered here, two of them together.

- **A role grows only by the person's grant:** the change gives an agent no new role and no access to anybody's conversation. It lets the agent set the engine and the model of a conversation in which only it and its owner ever wrote. An engine somebody chose, a conversation bound to someone else and a team conversation stay refused. Every switch is recorded with its own mark and can be taken back in one step.
- **"On it" counts as an answer:** this is new with this change. Until now one message of the owner was enough for a no; now the switch is possible once the agent itself has written after it. The server cannot judge whether the request is finished, so a short acknowledgement counts, and the paper says so. The message is not lost: it stays in the conversation's record, and the new session starts from the recent messages. A notice the server writes by itself does not count as an answer.
- **One computer's record while another is away:** the limit is not new, but it now also holds for conversations that nobody named as workers. The check reads the record of the computer that makes the change and asks no other one. If that record does not reach back to the beginning of the conversation, the answer is no. A message that only an absent computer has seen can be missed. What could follow is a switch that should have waited; no message is deleted by it, and one step takes it back.
- **Another person ever wrote there, and one undo is left alone:** both limits stood before this change, which only opens. The first looks who wrote in the conversation. The second leaves an undo alone, because the server cannot tell whether a person or an agent asked for it. Every refusal is recorded with its reason, so a case that should have been open can be seen and gets a change of its own. A person who may set the engine there can still do it.
- **The new engine gets only the recent messages:** the change does not touch this. Every switch between engines works this way today, also one the owner asks for, and the server says so when it happens. The earlier messages stay in the conversation's record. New is only that more conversations can be switched.
- **Two changes of model called the owner's orders:** the sentence now says what the server does. The settings name the message that holds the order; the server looks it up, checks that the owner wrote it and compares its whole text with a stored fingerprint. This change does not touch that check.

### Second-pass review

**Reviewer:** Constitutional Alignment

Constitutional Alignment read the code and papers. The change opens engine and model switches only for conversations that meet the recorded conditions, and preserves the existing refusal boundaries. The two early red cases are documented as cases that cannot run on the old code because the change replaces the part they are given.

Tier 1. Runtime file: src/core/standingEngineRule.ts, src/core/topicProfileWriteSurface.ts, src/core/types.ts, src/messaging/TelegramAdapter.ts. Test file: tests/integration/standing-engine-rule-real-parts.test.ts, tests/unit/standing-engine-rule.test.ts, tests/unit/telegram-standing-rule-log.test.ts.

- **Harm removed.** An agent had to ask its owner to write in a conversation just to make an engine switch possible.
- **Smallest change.** Allow the agent to switch engine or model when nobody but the owner ever wrote, no owner message waits, nobody else chose the engine, and the target has room.
- **Left out on purpose.** No order to move work, no reading of an owner message as an order, no change to thinking mode or effort, and no change to owner-ordered model protections.
- **Over-block and under-block.** A conversation with another person, an owner message waiting, an engine chosen by someone, or an unreadable check remains refused.
- **Failure.** If the log, ownership or capacity cannot be read, the switch is refused and its reason is recorded.
- **Does the server wait?** No. The rule reads records that are already there and asks nobody. A refusal comes back at once with its reason.
- **Layer and authority.** The agent may now change engine and model where only it and the owner wrote and nobody else chose the engine. A choice the owner made stays, and a message of the owner is never read as an order to switch. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The rule reads the conversation record of the computer that answers the request. A message written on a computer that is switched off is not seen until that record arrives here. If the beginning of the log is missing, the switch is refused.
- **External surfaces.** The refusal text an agent receives when it asks for a switch, and the kept record of the request, which names the settings asked for and never a message text.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: After installation, one real switch to Codex in a conversation without another person is looked at, together with the refusals of the first week.

### Seen before

- **Searched:** the rule for conversations in which only the agent writes, the shared write path for conversation settings, the message log reader and the earlier changes that decide who chose a setting.
- **Found:** the rule allowed such a conversation only to leave a full Codex. A switch to Codex was refused, whatever the log said, and the refusal did not say what was missing.
- **Changed:** one rule for both directions, for engine and model. It reuses the existing decision on who chose a setting.

### Constitution check

The constitution check was run on 30 December 2026 against 113 standards and named seven possible points. All are answered here, two of them together.

- **A role grows only by the person's grant:** the change gives an agent no new role and no access to anybody's conversation. It lets the agent set the engine and the model of a conversation in which only it and its owner ever wrote. An engine somebody chose, a conversation bound to someone else and a team conversation stay refused. Every switch is recorded with its own mark and can be taken back in one step.
- **"On it" counts as an answer:** this is new with this change. Until now one message of the owner was enough for a no; now the switch is possible once the agent itself has written after it. The server cannot judge whether the request is finished, so a short acknowledgement counts, and the paper says so. The message is not lost: it stays in the conversation's record, and the new session starts from the recent messages. A notice the server writes by itself does not count as an answer.
- **One computer's record while another is away:** the limit is not new, but it now also holds for conversations that nobody named as workers. The check reads the record of the computer that makes the change and asks no other one. If that record does not reach back to the beginning of the conversation, the answer is no. A message that only an absent computer has seen can be missed. What could follow is a switch that should have waited; no message is deleted by it, and one step takes it back.
- **Another person ever wrote there, and one undo is left alone:** both limits stood before this change, which only opens. The first looks who wrote in the conversation. The second leaves an undo alone, because the server cannot tell whether a person or an agent asked for it. Every refusal is recorded with its reason, so a case that should have been open can be seen and gets a change of its own. A person who may set the engine there can still do it.
- **The new engine gets only the recent messages:** the change does not touch this. Every switch between engines works this way today, also one the owner asks for, and the server says so when it happens. The earlier messages stay in the conversation's record. New is only that more conversations can be switched.
- **Two changes of model called the owner's orders:** the sentence now says what the server does. The settings name the message that holds the order; the server looks it up, checks that the owner wrote it and compares its whole text with a stored fingerprint. This change does not touch that check.

### Framework generality

The rule checks the conversation record, ownership, engine choice and target capacity before allowing a switch.

## Member: The Development page says when feedback waits and nothing moves

- **Harm:** whoever opens the page reads that all is well, although the problems in the queue are not getting fewer. They look again and again and never learn from the page that it stands still.
- **Smallest change:** when problems wait and no repair runs, the line and the sentence say so, with the time of the last sorting. The page already reads all of these numbers. The three lines of the page no longer repeat the name that stands right before them, because on a phone that pushed the fact out of sight.
- **Left out on purpose:** a better order of the whole part, how many problems were finished this week, and new reports that nobody has sorted. They come as a change of their own.

### Summary of the change

buildFeedback computes still = work items picked and neither a live attempt nor an open pull request. Then the line names the count, that no repair is running and the last sorting; the sentence says the same and the tone is muted. In every other case line, sentence and tone are unchanged.

### Decision-point inventory

None is added.

### 1. Over-block

None. Nothing is blocked; one sentence changes.

### 2. Under-block

A fix that has waited for its review for days still counts as work in progress, so the page keeps the ordinary sentence. New reports that never reached the queue are not in the number.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that writes the sentences of the Feedback part.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page only shows numbers of the server.

### 4. Signal and authority

None is added. The change only shows. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The overall heading of the page joins the lines of its parts, so the true line also stands there. Approvals that wait for the owner still come first.

### 6. External surfaces

The Development page of the work console: the Feedback line, its sentence and its tone.

### 6b. Operator-surface quality

The line gives the fact first and in words: how many wait, that no repair is running, when reports were last sorted. If an approval waits, that still comes first. The page asks for no decision and has no new button.

### 6c. Delight the user

Four pictures with invented entries, at 390 and 1280 pixels: twelve problems wait and no repair runs. Before, the line says "nothing needs you" with a calm dot, and the text says that feedback is being fixed on its own. After, the line says "12 waiting, no repair running" and the dot is no longer calm. The list below is the same in all four.

1. Clear visual hierarchy: the fact stands in the closed line, the detail below it.
2. One obvious next action: a tap opens the section, as before.
3. Calm spacing and type: the forms of the page are unchanged, and the name no longer stands there twice.
4. No internal ids or raw formatting: plain words only.
5. At 390 pixels the fact fits; the time of the last sorting is cut there and stands in full below.

- Before: upgrades/side-effects/shots/the-feedback-line-says-when-nothing-moves/before-390.png

![Before: the Feedback section, invented entries. Phone](shots/the-feedback-line-says-when-nothing-moves/before-390.png)

- After: upgrades/side-effects/shots/the-feedback-line-says-when-nothing-moves/after-390.png

![After: the Feedback section, invented entries. Phone](shots/the-feedback-line-says-when-nothing-moves/after-390.png)

- Before: upgrades/side-effects/shots/the-feedback-line-says-when-nothing-moves/before-1280.png

![Before: the Feedback section, invented entries. Computer](shots/the-feedback-line-says-when-nothing-moves/before-1280.png)

- After: upgrades/side-effects/shots/the-feedback-line-says-when-nothing-moves/after-1280.png

![After: the Feedback section, invented entries. Computer](shots/the-feedback-line-says-when-nothing-moves/after-1280.png)

### 7. Multi-machine posture

The page shows the machine that works on feedback, as before. A machine that does not repair problems shows the same as today. For a team: nobody sees more than before.

### 8. Rollback cost

Revert the commit. The page then shows the old sentence.

### Conclusion

The page says when the queue stands still. Without the change exactly 9 of 71 cases of the two changed test files fail: four new ones, and five that expect the line without the repeated name. With the change all 343 cases of the near files pass.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, start or repeat is added.

### Evidence pointers

eight new cases in tests/unit/console-development.test.ts, and the expected line in tests/unit/console-pace-window.test.ts. Without the change exactly 9 of 71 cases of the two changed test files fail: four new ones, and five that expect the line without the repeated name. With the change all 343 cases of the near files pass.

### Seen before

- **Searched:** every place in the page that writes a sentence about feedback, the source of each number, and the open changes on the same file.
- **Found:** the number of waiting problems already leaves finished work out. The time of the last sorting is the last usable answer of the sorting model, so a report that was only kept does not move it.
- **Differs:** no earlier change looked at whether a repair is running when it chose the calm sentence.

### Constitution check

One completed run on 30 December 2026 on this record: 113 standards, one point.

- **Bug-Fix Evidence Bar.** The run asked for the original fault on the real page and not only in unit tests. Done: before and after were opened in a browser at phone width with invented numbers. Before, the line read "Feedback: nothing needs you, 0 t…" and was shown as calm, with 12 problems waiting and no repair running. After, it reads "12 waiting, no repair running, last …" and is not calm. The look also found that the doubled name cut the fact off on a phone; that is repaired here.

**Simplest route.** One condition on numbers the page already has, and one word less on the line. A new reading or a new part of the page was not needed.

### Second-pass review

**Reviewer:** echo-instar-dashboard-makeover, not the author
**Verdict:** PASS on the code, after two points that were repaired

- On a phone the line hid the new fact behind "nothing needs you". The count now comes first, and what a person must do still comes before it.
- With the shipping tools off, the shortened line stopped the whole page from opening. An empty line is now accepted, and a case of its own checks all three sections.
- The reviewer looked at the pictures of the page at phone width: the phrase fits, and the muted tone is right.
- The reviewer did not run the tests.

The four pictures were **opened by the reviewer** on 30 December 2026: before-390.png, after-390.png, before-1280.png, after-1280.png. In the reviewer's words: "At both widths the old summary implied repairs were underway despite zero active fixes, while the revised heading shows “12 waiting, no repair running” in full, matching the visible queue and counts, with the last sorting time cut short in the phone heading but readable in the expanded text."

Tier 1. Runtime file: dashboard/console/development-model.js and dashboard/console/development.js. Test file: eight new cases in tests/unit/console-development.test.ts, and the expected line in tests/unit/console-pace-window.test.ts.

- **Harm removed.** Whoever opens the page reads that all is well, although the problems in the queue are not getting fewer. They look again and again and never learn from the page that it stands still.
- **Smallest change.** When problems wait and no repair runs, the line and the sentence say so, with the time of the last sorting. The page already reads all of these numbers. The three lines of the page no longer repeat the name that stands right before them, because on a phone that pushed the fact out of sight.
- **Left out on purpose.** A better order of the whole part, how many problems were finished this week, and new reports that nobody has sorted. They come as a change of their own.
- **Over-block and under-block.** A pause of a few minutes between two repairs also shows the new sentence. It is true at that moment and goes away with the next repair.
- **Failure.** If one of the numbers cannot be read, the page says that it can't tell, as before.
- **Does the server wait?** No. The page asks the server for nothing new.
- **Layer and authority.** None is added. The change only shows. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page shows the machine that works on feedback, as before. A machine that does not repair problems shows the same as today. For a team: nobody sees more than before.
- **External surfaces.** The Development page of the work console: the Feedback line, its sentence and its tone.
- **Rollback.** Revert the commit. The page then shows the old sentence.
- LIVE: with the installation, on the Development page

### Seen before

- **Searched:** every place in the page that writes a sentence about feedback, the source of each number, and the open changes on the same file.
- **Found:** the number of waiting problems already leaves finished work out. The time of the last sorting is the last usable answer of the sorting model, so a report that was only kept does not move it.
- **Differs:** no earlier change looked at whether a repair is running when it chose the calm sentence.

### Constitution check

One completed run on 30 December 2026 on this record: 113 standards, one point.

- **Bug-Fix Evidence Bar.** The run asked for the original fault on the real page and not only in unit tests. Done: before and after were opened in a browser at phone width with invented numbers. Before, the line read "Feedback: nothing needs you, 0 t…" and was shown as calm, with 12 problems waiting and no repair running. After, it reads "12 waiting, no repair running, last …" and is not calm. The look also found that the doubled name cut the fact off on a phone; that is repaired here.

**Simplest route.** One condition on numbers the page already has, and one word less on the line. A new reading or a new part of the page was not needed.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page only shows numbers of the server.
