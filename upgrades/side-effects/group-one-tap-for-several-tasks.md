# Side-Effects Review — Group: one tap approves the tasks a message names, and two unused pieces go

**Version / slug:** `group-one-tap-for-several-tasks`

**Change class:** capability — ladder: not applicable: one button runs the ordinary approval of each named card, with the proof and the limits each one has today, and a revert takes it away

1. **Harm, one per member:** (1) When a piece of work had several tasks, the owner had to open and approve each one by itself, although the agent asked for them in one message. (2) The lookup table told every agent that a file holds an order of sources to check before a broad search. The file starts as a placeholder, and nothing ever wrote the guide into it. (3) The code that keeps the list of agents on a computer held two ways to lock and write it, with two different rules for waiting. Only one was ever used, and a repair could have been built on the wrong one. No fault is known today.
2. **Smallest change:** (1) A Telegram reply that links two to ten waiting cards of one piece of work gets a list written by the server and one button for exactly the everyday tasks in it. The tap runs the ordinary approval of each; before anything is written, the list is compared with the cards as they are now. (2) The guide text that nothing used goes, and the description says that the file holds local notes and starts empty. (3) The unused function and its options go, 41 lines.
3. **Left out:** (1) Spending, credentials, lasting access, trust raises, pairing, work that leaves the team, custom app versions and bound decisions. "Approve all" stays as it is, with its present proof. (2) The placeholder, the occasions that lead to the file, every existing file, and the old release note. (3) The lock that is in use, how long it waits, the repair of a stale lock and the format of the list.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Every task keeps its own ordinary approval; nothing that is not everyday work is in the tap | group-one-tap-for-several-tasks.md | upgrades/side-effects/one-tap-for-several-tasks.eli16.md |
| The file and every existing note stay | group-one-tap-for-several-tasks.md | upgrades/side-effects/one-tap-for-several-tasks.eli16.md |
| The lock that is in use is not touched | group-one-tap-for-several-tasks.md | upgrades/side-effects/one-tap-for-several-tasks.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is small: one adds a button to a message, two take away what nothing used, and they are independent. One test run serves them. Each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A card whose title holds a star, a bracket or a similar sign gets no quick button; its link stays.
2. **Under-block:** Telegram hands a very old message back without its text; then nothing is approved and each task is opened by its link.
3. **Level of abstraction:** each change stands in the one place that decides the matter.
4. **Signal vs authority:** no authority changes. The proven tap of the owner approves, and each task runs its ordinary approval with the same proof; the other two members decide nothing. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Work can start as soon as one task is approved. A second tap in the moment of the first is told "already decided" and starts nothing. Nothing called the guide text. Every write to the list uses the same lock as before.
6. **External surfaces:** one new button and one list under a Telegram message, and the answers to the tap; one line in the lookup table that agents read; nothing a person sees in the list of agents.
7. **Multi-machine posture:** a message that another machine sends gets no button, as with one task today; its links stay. The tap is judged on the machine that holds the tasks.
8. **Rollback cost:** revert the commit, or one member's files. No data is converted. A button that was already sent then approves nothing and says so.

## Framework generality

The server writes the list for any reply, so it is the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The tap for several tasks: without the change 16 of 52 cases of the two test files pass and exactly the 36 planned ones fail; with it, joined with main, all 21,859 cases of the 411 named files pass (20,982 unit, 746 integration, 131 end to end). Three more are switched off in main itself.
- The research notes: a removal, so no test can fail before it; joined with main all 82 cases of the 10 named files pass (all unit), none skipped.
- The list of agents: a removal, so no test can fail before it; joined with main all 606 cases of the 33 named files pass (369 unit, 126 integration, 111 end to end); one more is switched off in main itself.

## 6b. Operator-surface quality

Agent proposes, operator approves: the agent names tasks, the server writes the list from the cards, and only the proven tap of the owner approves. The question stands first, then the numbered titles, then one button that says how many it approves. No code or id is shown.

## 6c. Delight the user

Several tasks, one question, one tap.

The pictures show a drawn Telegram message with the real words of the server and invented tasks, no real message and no physical phone.

The message with three tasks, phone:

Before: upgrades/side-effects/shots/one-yes-for-named-tasks/before-390.png
After: upgrades/side-effects/shots/one-yes-for-named-tasks/after-390.png

The answer to the tap, phone:

Before: none — new screen: before this change there was no button to tap
After: upgrades/side-effects/shots/one-yes-for-named-tasks/after-tap-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A button waits for the owner only.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each change stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 December 2026 (the research notes twice), every run completed; every point is answered in the member's record: six possible points for the tap, all answered; the code stayed, one possible point for the research notes, answered in the text, no point for the list of agents.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the page), each one opened:** upgrades/side-effects/shots/one-yes-for-named-tasks/before-390.png, upgrades/side-effects/shots/one-yes-for-named-tasks/after-390.png, upgrades/side-effects/shots/one-yes-for-named-tasks/after-tap-390.png. The question, the three numbered titles, the button and the answer are as agreed.

## Agent proposes, operator approves

1. **Does the operator approve a pre-filled request rather than construct one?** Yes. The agent names the tasks; the owner sees the finished list and taps once.
2. **Is the authority text authored by the server from structured data?** Yes. The server writes the list from the cards and compares it with them again before each write; words of the agent never become part of it.

## Member: One tap approves the everyday tasks a message names

- **Harm:** when a piece of work had several tasks, the owner had to open and approve each one by itself, although the agent asked for them in one message. A message with one task had buttons; a message with two or more had none.
- **Smallest change:** a Telegram reply that links two to ten waiting cards of one piece of work gets a list written by the server from the cards, and one button for exactly the everyday tasks in it. The tap runs the ordinary approval of each. The list and the button are compared with the cards as they are now before anything is written.
- **Left out on purpose:** every approval that is not everyday work: spending, credentials, lasting access, trust raises, pairing, work that leaves the team, custom app versions and bound decisions. Approving everything that waits stays as it is, with its present proof.

### Summary of the change

One tap runs several ordinary approvals, each named and bound to its state. Tier 2: it touches the approval of everyday work, adds no authority and no proof level, and is undone by a revert.

### Decision-point inventory

Three. May this card share a yes: everyday, inside the team, no pairing. Is the list still true: title, act, order, id, state, project and topic are written again and compared with the button and the visible text. Is it still true at the moment of each write: compared again.

### 1. Over-block

A card whose title holds a star, a bracket or a similar sign loses the quick button it has today; its link stays.

### 2. Under-block

Telegram hands an old message back without its text. Then nothing is approved, and each task is opened by its link.

### 3. Level-of-abstraction fit

Simplest sound route: the code that already writes and judges the one-card buttons, so both follow the same rules.

### Framework generality

The list is written by the server for any reply, so it is the same for claude-code, codex-cli, gemini-cli and every other framework.

### 4. Signal and authority

No authority changes. The proven tap of the owner approves, as with one card; each task runs its ordinary approval with the same proof. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model judgment is made. The rules are fixed: the everyday rule of the board, and an exact comparison of the list with the cards.

### 5. Interactions

Work can start as soon as one task is approved; the list promises no order. A second tap in the moment of the first is told "already decided" a moment early and starts nothing. Linked cards that are decided or on hold are not mentioned in the list. A task that is "not included" and decided first does not disturb the others.

### 6. External surfaces

One new button under a Telegram message, one list above it, and six new answers to a tap. No new route, setting or stored field.

### 6b. Operator-surface quality

Agent proposes, operator approves: the agent names tasks, the server writes the list, only the proven tap of the owner approves. The words are plain; no code or id is shown.

### 6c. Delight the user

Several tasks, one question, one tap.

1. Clear visual hierarchy: the question stands first, then the numbered tasks, then the button.
2. One obvious next action: "Approve these 3".
3. Calm spacing and type: one line for each task, exclusions apart.
4. No internal ids or raw formatting: titles only, exactly as on the card.
5. Polish matched across surfaces: the same words as the one-card button and the board.

The pictures show a drawn Telegram message with the real words of the server and invented tasks, at phone width.

Phone width

- Before: upgrades/side-effects/shots/one-yes-for-named-tasks/before-390.png

![Before: the message with three links and no button. Phone width](shots/one-yes-for-named-tasks/before-390.png)

- After: upgrades/side-effects/shots/one-yes-for-named-tasks/after-390.png

![After: the message with the list and the button. Phone width](shots/one-yes-for-named-tasks/after-390.png)

After the tap

- After the tap: upgrades/side-effects/shots/one-yes-for-named-tasks/after-tap-390.png

![After the tap: the answer and the settled button. Phone width](shots/one-yes-for-named-tasks/after-tap-390.png)

### 7. Multi-machine posture

A message that another machine sends for this one gets no button, as with one card today; its links stay. The tap is judged on the machine that holds the board. Nothing new is stored or passed on.

### 8. Rollback cost

Revert the change. Buttons already sent then answer that the card is not on the board any more; nothing is stored in a new place.

### Conclusion

The owner gives one yes for the tasks he sees named, and each of them keeps its own approval. In the cases, with the real board, the real reply route and the real formatter: three tasks, one tap, three ordinary approvals; before, the same message carried no button.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added. A button waits for the owner only.

### Evidence pointers

tests/integration/work-card-named-tasks-routes.test.ts, tests/e2e/work-board-alive.test.ts. In the cases, with the real board, the real reply route and the real formatter: three tasks, one tap, three ordinary approvals; before, the same message carried no button.

### Seen before

- **Searched:** the approval of a card on every surface, the one-card buttons in Telegram, the approval of several cards on the board page, the document on everyday answers, and the way a tap reaches the server.
- **Found:** the board page already approves several chosen cards as single approvals. In Telegram the buttons exist for exactly one card.
- **Found beside it:** the document on everyday answers keeps "approve all" at a stronger proof. This change does not touch that. It covers only tasks that are named one by one, each in the state shown; the reviewer for identity and security allowed that narrow case.
- **Found beside it:** the line under one card dropped signs such as < and > from the title, so two different titles could read the same. Such a card now gets no button, and an older Approve button under it no longer approves; its link stays.
- **Reused:** the proof of a tap, the digest of a card, the everyday rule, the board approval, and the tapped message that the lifeline already hands on.

### Constitution check

One completed run, 113 standards, six possible points, all answered here; the code stays.

- **Why at most ten tasks?** It is the limit the board page already has for approving several cards. A longer list is hard to read on a phone before a yes.
- **Why no button for a title with a formatting sign, instead of escaping it?** Two reviewers asked for the simple rule: a yes stands under the words it is given for, or there is no quick button. The link stays, and the card is approved there. On a real board it meets about one card in twenty.
- **Why no button when another machine sends the message?** It is the rule of the one-card button today. The links stay in the message; this change does not widen or narrow it.
- **"Already decided" a moment early?** Yes, for a second tap while the first is still being saved. It starts nothing and the first tap gives the true result. The record names it.
- **What does an old button say after a revert?** That the card is not on the board any more. It approves nothing. The sentence is the one the server has today for a button it cannot read.
- **Is a path of steps missing, and what about other surfaces?** No new kind of approval is added: each task gets the ordinary one. The console already approves several chosen cards at once. Other chats have no approval buttons for cards today, so there is nothing to bring level.

### Second-pass review

**Reviewer:** Identity and Security Levels and Ladder Operations, two sessions that did not write the change, read the whole difference on 26 December 2026. One Decision Card read the sentences.

**Verdict:** PASS on the code from both

1. Identity and Security Levels allowed the narrow case first: a list of named everyday tasks of one piece of work. Approving everything that waits, pairing, work that leaves the team, custom code and sensitive acts stay outside.
2. The reader found that the title in the list lost signs: "< 5 days" and "> 5 days" would have read the same. A card whose title would not stand as written now gets no button, in a list or alone, and an older Approve button under such a title no longer approves. Hold stays.
3. The reader found that a card could move to another project without the button noticing. The project is now part of what the button binds and is compared again at each write.
4. One Decision Card found that a task "not included", when decided first, would have spoiled the tap on the others. Only the question and the numbered tasks are bound now.
5. All tasks are judged before the first write, each once more at its own write; a failure stops there and names what is approved.
6. Asked for by the readers and written here: a second tap in the moment of the first says "already decided" a moment early; linked cards that are decided or on hold are not mentioned in the list.

**Pictures reviewed (One Decision Card):** all three were opened: `before-390.png`, `after-390.png`, `after-tap-390.png`. The question, the three numbered titles, the button and the answer are as agreed, and the sentences have its yes.

Tier 1. Runtime file: src/server/workCardTelegramTap.ts, src/server/routes.ts, src/messaging/TelegramAdapter.ts, src/data/awareness/work-board-cards-instead-of-asking.md. Test file: tests/integration/work-card-named-tasks-routes.test.ts, tests/e2e/work-board-alive.test.ts.

- **Harm removed.** When a piece of work had several tasks, the owner had to open and approve each one by itself, although the agent asked for them in one message. A message with one task had buttons; a message with two or more had none.
- **Smallest change.** A Telegram reply that links two to ten waiting cards of one piece of work gets a list written by the server from the cards, and one button for exactly the everyday tasks in it. The tap runs the ordinary approval of each. The list and the button are compared with the cards as they are now before anything is written.
- **Left out on purpose.** Every approval that is not everyday work: spending, credentials, lasting access, trust raises, pairing, work that leaves the team, custom app versions and bound decisions. Approving everything that waits stays as it is, with its present proof.
- **Over-block and under-block.** Over-block: a card whose title holds a sign Telegram could read as formatting gets no quick button, also where one card had it before; about one card in twenty on a real board. Tasks of different projects get no shared button. Under-block: none found; each task passes the same checks as with its own button.
- **Failure.** If the list cannot be written, the message goes out with its links and no button. If a write fails, the tap stops there and names the approved ones.
- **Does the server wait?** None. The cards are read in memory.
- **Layer and authority.** No authority changes. The proven tap of the owner approves, as with one card; each task runs its ordinary approval with the same proof. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A message that another machine sends for this one gets no button, as with one card today; its links stay. The tap is judged on the machine that holds the board. Nothing new is stored or passed on.
- **External surfaces.** One new button under a Telegram message, one list above it, and six new answers to a tap. No new route, setting or stored field.
- **Rollback.** Revert the change. Buttons already sent then answer that the card is not on the board any more; nothing is stored in a new place.
- LIVE: on with the installation, wherever the Work Board and Telegram are on.

### Seen before

- **Searched:** the approval of a card on every surface, the one-card buttons in Telegram, the approval of several cards on the board page, the document on everyday answers, and the way a tap reaches the server.
- **Found:** the board page already approves several chosen cards as single approvals. In Telegram the buttons exist for exactly one card.
- **Found beside it:** the document on everyday answers keeps "approve all" at a stronger proof. This change does not touch that. It covers only tasks that are named one by one, each in the state shown; the reviewer for identity and security allowed that narrow case.
- **Found beside it:** the line under one card dropped signs such as < and > from the title, so two different titles could read the same. Such a card now gets no button, and an older Approve button under it no longer approves; its link stays.
- **Reused:** the proof of a tap, the digest of a card, the everyday rule, the board approval, and the tapped message that the lifeline already hands on.

### Constitution check

One completed run, 113 standards, six possible points, all answered here; the code stays.

- **Why at most ten tasks?** It is the limit the board page already has for approving several cards. A longer list is hard to read on a phone before a yes.
- **Why no button for a title with a formatting sign, instead of escaping it?** Two reviewers asked for the simple rule: a yes stands under the words it is given for, or there is no quick button. The link stays, and the card is approved there. On a real board it meets about one card in twenty.
- **Why no button when another machine sends the message?** It is the rule of the one-card button today. The links stay in the message; this change does not widen or narrow it.
- **"Already decided" a moment early?** Yes, for a second tap while the first is still being saved. It starts nothing and the first tap gives the true result. The record names it.
- **What does an old button say after a revert?** That the card is not on the board any more. It approves nothing. The sentence is the one the server has today for a button it cannot read.
- **Is a path of steps missing, and what about other surfaces?** No new kind of approval is added: each task gets the ordinary one. The console already approves several chosen cards at once. Other chats have no approval buttons for cards today, so there is nothing to bring level.

### Framework generality

The list is written by the server for any reply, so it is the same for claude-code, codex-cli, gemini-cli and every other framework.

## Member: The research notes are described as what they are

- **Harm:** the lookup table told every agent that a file holds an order of sources to check before a broad search. The file starts as a placeholder. The guide text stood in the code, but in none of the 23 versions that can still be read did anything write it to the file.
- **Smallest change:** the text that nothing writes to the file goes, and the description says what the file is: local notes that start empty. One sentence in an audit report is corrected.
- **Left out on purpose:** the placeholder itself, the occasions that lead to the file, every existing file of an agent, and the old release note, which stays as it was published.

### Summary of the change

An uncalled method of 73 lines goes, one description becomes true, one sentence in a report is corrected. Tier 1.

### Decision-point inventory

None. No decision is added, moved or removed.

### 1. Over-block

None. No check is added or tightened.

### 2. Under-block

None. No check is removed or loosened.

### 3. Level-of-abstraction fit

Simplest sound route: the entry itself, where the wrong promise stands.

### Framework generality

The lookup table is the same for every framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The file, its name and the occasions that lead to it stay. The table is written again at an update, so existing agents get the true line too; their notes are not rewritten.

### 6. External surfaces

One description line in the lookup table that every agent reads.

### 7. Multi-machine posture

Nothing is stored, sent or replicated in a new way. Each machine runs the same code as before. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.

### 8. Rollback cost

Revert the change. Nothing stored has to be repaired.

### Conclusion

The table no longer promises something the file does not hold. No call was found in any of the 23 readable versions that contain the method. The file a new agent gets is the same before and after.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, loop or automatic action is added.

### Evidence pointers

tests/unit/ContextHierarchy.test.ts (existing, unchanged). No call was found in any of the 23 readable versions that contain the method. The file a new agent gets is the same before and after.

### Seen before

- **Searched:** every use of the method, by name and by computed name, in source, tests, scripts and templates, and its history.
- **Found:** the method and the placeholder came in together, and none of the 23 readable versions called the method; the earliest records are incomplete.
- **Extend:** nothing is written new. If a guide is wanted, that is a decision of its own; the text stays readable in the history.

### Constitution check

Two completed runs on 26 December 2026, 113 standards each, one possible point (claims and their evidence), answered in the text; the code stays.

- **The claim that the guide never arrived goes further than the evidence.** True. The record now says what was looked at: in none of the 23 versions that can still be read did anything write it, and the earliest records are incomplete. One leftover of the wider wording was corrected after the second run.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole difference on 26 December 2026.

**Verdict:** PASS on the code

1. The removed method has no caller. The place that writes the file writes a short placeholder, nothing calls the method by a computed name, and no test names it.
2. A new agent gets the same file as before. Only the description in the lookup table changes, and it becomes true. Existing files are not touched.
3. Asked for by the reader and written here: the guide announced in an earlier version was not written to the file in any version that can still be read, so nobody loses anything known. The change is not without any effect, because the description line changes for every agent.
4. Noted by the reader, not part of this change: five occasions still send an agent to this file, which starts empty. Whether that entry should go too is a question of its own.

Tier 1. Runtime file: src/core/ContextHierarchy.ts. Test file: tests/unit/ContextHierarchy.test.ts (existing, unchanged).

- **Harm removed.** The lookup table told every agent that a file holds an order of sources to check before a broad search. The file starts as a placeholder. The guide text stood in the code, but in none of the 23 versions that can still be read did anything write it to the file.
- **Smallest change.** The text that nothing writes to the file goes, and the description says what the file is: local notes that start empty. One sentence in an audit report is corrected.
- **Left out on purpose.** The placeholder itself, the occasions that lead to the file, every existing file of an agent, and the old release note, which stays as it was published.
- **Over-block and under-block.** Over-block: none, no check is added or tightened. Under-block: none, no check is removed or loosened.
- **Failure.** Nothing new can fail. The lookup table is built as before.
- **Does the server wait?** None. No new work at run time.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing is stored, sent or replicated in a new way. Each machine runs the same code as before. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.
- **External surfaces.** One description line in the lookup table that every agent reads.
- **Rollback.** Revert the change. Nothing stored has to be repaired.
- LIVE: on with the installation; no setting.

### Seen before

- **Searched:** every use of the method, by name and by computed name, in source, tests, scripts and templates, and its history.
- **Found:** the method and the placeholder came in together, and none of the 23 readable versions called the method; the earliest records are incomplete.
- **Extend:** nothing is written new. If a guide is wanted, that is a decision of its own; the text stays readable in the history.

### Constitution check

Two completed runs on 26 December 2026, 113 standards each, one possible point (claims and their evidence), answered in the text; the code stays.

- **The claim that the guide never arrived goes further than the evidence.** True. The record now says what was looked at: in none of the 23 versions that can still be read did anything write it, and the earliest records are incomplete. One leftover of the wider wording was corrected after the second run.

### Framework generality

The lookup table is the same for every framework.

## Member: One way to write the list of agents

- **Harm:** the code that keeps the list of agents on a computer held two ways to lock and write it, with two different rules for waiting. Only one was ever used. Whoever reads the code has to find out which one counts, and could build on the wrong one. No fault is known today.
- **Smallest change:** the unused function and its options go. 41 lines.
- **Left out on purpose:** the lock that is in use, how long it waits, what happens when it is taken, the repair of a stale lock and the format of the list.

### Summary of the change

One function without a caller and its options go. Tier 1.

### Decision-point inventory

None. No decision is added, moved or removed.

### 1. Over-block

None. No check is added or tightened.

### 2. Under-block

None. No check is removed or loosened.

### 3. Level-of-abstraction fit

Simplest sound route: the file itself; nothing outside knew the function.

### Framework generality

No difference between frameworks beyond what is named above.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

None. The import of the lock library stays, because the function in use needs it.

### 6. External surfaces

None.

### 7. Multi-machine posture

Nothing is stored, sent or replicated in a new way. Each machine runs the same code as before. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.

### 8. Rollback cost

Revert the change. Nothing stored has to be repaired.

### Conclusion

There is one way to write the list of agents. No call was found; the function was not visible outside its file. All nine writers are unchanged.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, loop or automatic action is added.

### Evidence pointers

tests/unit/agent-registry.test.ts, tests/unit/agent-registry-paths.test.ts, tests/e2e/agent-registry-isolated-process.test.ts (existing, unchanged). No call was found; the function was not visible outside its file. All nine writers are unchanged.

### Seen before

- **Searched:** every use of the function and of its options in the file, which does not hand them out, and in the whole code by name.
- **Found:** no use. All nine places that write the list use the other function.
- **Extend:** nothing is written new.

### Constitution check

One completed run on 26 December 2026, 113 standards, no point.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference on 26 December 2026.

**Verdict:** PASS on the code

1. A private function and its private settings, with no caller left in the file.
2. Every writer uses the other function, which is not touched.
3. No failing run is planned, because it is a removal.

Tier 1. Runtime file: src/core/AgentRegistry.ts. Test file: tests/unit/agent-registry.test.ts, tests/unit/agent-registry-paths.test.ts, tests/e2e/agent-registry-isolated-process.test.ts (existing, unchanged).

- **Harm removed.** The code that keeps the list of agents on a computer held two ways to lock and write it, with two different rules for waiting. Only one was ever used. Whoever reads the code has to find out which one counts, and could build on the wrong one. No fault is known today.
- **Smallest change.** The unused function and its options go. 41 lines.
- **Left out on purpose.** The lock that is in use, how long it waits, what happens when it is taken, the repair of a stale lock and the format of the list.
- **Over-block and under-block.** Over-block: none, no check is added or tightened. Under-block: none, no check is removed or loosened.
- **Failure.** As before. No path that runs was changed.
- **Does the server wait?** None. No new work at run time.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing is stored, sent or replicated in a new way. Each machine runs the same code as before. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.
- **External surfaces.** None.
- **Rollback.** Revert the change. Nothing stored has to be repaired.
- LIVE: on with the installation; no setting.

### Seen before

- **Searched:** every use of the function and of its options in the file, which does not hand them out, and in the whole code by name.
- **Found:** no use. All nine places that write the list use the other function.
- **Extend:** nothing is written new.

### Constitution check

One completed run on 26 December 2026, 113 standards, no point.

### Framework generality

No difference between frameworks beyond what is named above.
