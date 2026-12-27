# Side-Effects Review — Group: screen words end no session, and working projects fold in the inbox

**Version / slug:** `group-screen-words-and-inbox-folds`

**Change class:** correction — corrects: observed: the code was read on 26 December 2026, and every agent is set up with three standard phrases that end a session when one of them stands on its last thirty lines; on 27 December 2026 the two folded groups of the inbox were empty, although projects were working — surface: the list `completionPatterns` in the settings of an agent and the view Inbox on the page Conversations

1. **Harm, one per member:** (1) Every agent was set up with three standard phrases. When one of them stood on the last thirty lines of a session, the session was ended as finished, also when it had only read the phrase in a file or was still working. Read in the code on 26 December 2026; reported once before; not counted since. (2) The Inbox view was built to fold work that runs by itself. A project with one finished card, or with a point that the owner judges at the very end, was treated as if it waited for the owner now. So hardly any chat was folded and the list was as long as before.
2. **Smallest change:** (1) New agents get an empty list, the setup guide shows an empty list, and the update empties the list of an agent that still has exactly the old three. LIVE: on with the installation. (2) Two conditions in the one line of the server that decides it, and one helper that says whose turn a point is. The page had its own copy of the same rule; it is removed, and the page reads the answer of the server. LIVE: on with the installation.
3. **Left out:** (1) A list that somebody changed stays and works as before. How a session is watched and ended is not touched. (2) Any change of the buttons, of the view that opens first, and of what counts as working or waiting.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The standard list of three phrases is empty, for new agents and after the update | group-screen-words-and-inbox-folds.md | upgrades/side-effects/screen-words-and-inbox-folds.eli16.md |
| A finished card or a last look of the owner no longer keeps a working project in the long list | group-screen-words-and-inbox-folds.md | upgrades/side-effects/screen-words-and-inbox-folds.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was read in the code or seen on a running server, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** Words on the screen end a session again when somebody writes them into `completionPatterns`. For the inbox a revert does.

## Side-effects questions

1. **Over-block:** A project with any open card stays in the ordinary list, also when the card is with the agent; a mistake on that side costs only a little space.
2. **Under-block:** A list that somebody changed can still end a session by its words; that is the choice of its owner. A program that shows its last word and stays open is closed later, by the rule for idle sessions or the age limit. A point for the owner can become the last one between two checks; the project is then folded until the page reads the list again.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The inbox answers nothing for the owner. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The check of the program itself comes before the look at the screen, so a session whose program ended is still noticed; the new settings count from the start of the server after the update. The setup guide .claude/skills/setup-wizard/SKILL.md shows the empty list too. The cards and the strip Needs you are untouched. On the Projects page the sentence beside a closed Finish changes when the agents still owe their part of the only point left; the button Finish itself is never opened by this change.
6. **External surfaces:** The settings file of an agent has an empty list where the three phrases stood; In the view Inbox other chats stand behind the buttons Working and Waiting.
7. **Multi-machine posture:** Each machine empties its own list of phrases with its own update. The inbox reads the projects over all machines that answer; when one did not answer, no chat is folded.
8. **Rollback cost:** revert the commit, or one member's files. A list of phrases that the update emptied stays empty and is harmless. The stricter rule of the inbox comes back.

## Framework generality

The list of phrases is the same for claude-code, codex-cli and gemini-cli, and a real terminal was tried for each of them. The inbox folds the same way whichever of claude-code, codex-cli and gemini-cli runs a project.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The words on the screen: without the repair, with the new tests, 10 of 19 cases of the three test files pass and exactly nine fail; with it, joined with main, all 5511 cases of the 290 named files pass (4930 unit, 334 integration, 247 end to end), and 8 more are switched off in main itself. One case about the journal, which looks at the clock, failed first on the Linux machine; the whole file then passed on the Mac mini.
- The inbox: without the repair, with the new tests, 153 of 157 cases of the four test files pass and exactly four fail; with it, joined with main, all 738 cases of the 29 named files pass (626 unit, 72 integration, 40 end to end), none skipped.

## 6b. Operator-surface quality

The settings of an agent show an empty list of phrases. No button or colour of the inbox changes, and the only new words are the reason beside a closed Finish. A question for the owner still stands on top. Agent proposes, operator approves: the view decides nothing.

## 6c. Delight the user

A person opens the inbox and sees at one glance how much runs without them.

The pictures come from a real browser with invented content.

The inbox as it opens. Phone:

Before: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/before-1-folded-390.png
After: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/after-1-folded-390.png

The inbox as it opens. Computer:

Before: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/before-1-folded-1280.png
After: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/after-1-folded-1280.png

The inbox with Working and Waiting tapped open. Phone:

Before: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/before-2-opened-390.png
After: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/after-2-opened-390.png

The inbox with Working and Waiting tapped open. Computer:

Before: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/before-2-opened-1280.png
After: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/after-2-opened-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The list of phrases is compared once, at an update. The inbox reads the project list it already reads.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The list of phrases is empty at every place that writes it. One rule on the server decides what the inbox folds, in place of two copies.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the words on the screen; one run for the inbox), every run completed; every point is answered in the member's record: four possible points for the words on the screen, all answered in the record, one point for the folded projects, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/working-projects-fold-in-the-inbox/before-1-folded-390.png, upgrades/side-effects/shots/working-projects-fold-in-the-inbox/after-1-folded-390.png, upgrades/side-effects/shots/working-projects-fold-in-the-inbox/before-1-folded-1280.png, upgrades/side-effects/shots/working-projects-fold-in-the-inbox/after-1-folded-1280.png, upgrades/side-effects/shots/working-projects-fold-in-the-inbox/before-2-opened-390.png, upgrades/side-effects/shots/working-projects-fold-in-the-inbox/after-2-opened-390.png, upgrades/side-effects/shots/working-projects-fold-in-the-inbox/before-2-opened-1280.png, upgrades/side-effects/shots/working-projects-fold-in-the-inbox/after-2-opened-1280.png. Before: Working holds one conversation, Waiting none, and six stand under Recent. After: Working holds three, Waiting one, and three stay under Recent; the mark for two unread messages moves with its conversation. Tapped open, the conversations stand in full under their heading. The strip Needs you, the Chief of Staff and all buttons stay where they were. Nothing is cut off or overlaps at either width.

## Member: Words on the screen no longer end a session

- **Harm:** every agent was set up with three standard phrases. When one of them stood on the last thirty lines of a session, the session was ended as finished, also when it had only read the phrase in a file or was still working. Read in the code on 26 December 2026; reported once before; not counted since.
- **Smallest change:** new agents get an empty list, and the update empties the list of an agent that still has exactly the old three.
- **Left out on purpose:** a list that somebody changed stays and works as before. How a session is watched and ended is not touched: a program that ended is still noticed, and a job that runs in an open window still ends by its own mark.

### Summary of the change

A default is emptied in five places and one step of the update empties the same old default in existing settings. Tier 1, the lightest of the review levels: no route, no stored field, no new authority; undone by a revert.

### Decision-point inventory

One: is this exactly the old standard list? Decided by comparing all three phrases in their order. Anything else counts as changed by somebody.

### 1. Over-block

None. The change refuses nothing and ends fewer sessions than before.

### 2. Under-block

An agent whose list was changed keeps it, also when one of the old phrases is still in it. A program that is of no more use but stays open is closed by the idle rule or the age limit, not at once.

### 3. Level-of-abstraction fit

Simplest sound route: the settings, because the fault is what stands in them. The rule that reads the list stays for those who want it.

### Framework generality

The list and the check are the same for claude-code, codex-cli, gemini-cli and every other framework. The real-terminal test runs once for each of the three.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An older version of Instar fills a missing list with the phrases again. So the update writes an empty list and does not remove the field; an older version leaves an empty list alone.

### 6. External surfaces

Nothing on a page or in a message. The setup guide and the settings file show an empty list.

### 7. Multi-machine posture

Each machine empties its own settings with its own update. Nothing is sent between machines. The new settings count from the server start that follows the update.

### 8. Rollback cost

Revert the change. Settings that were emptied stay empty and are harmless. An agent that wants the old phrases can write them into its list.

### Conclusion

The phrases catch no real end that the check of the program does not catch, and they could end a session at work. They go. On a real tmux, for a stand-in of each of the three programs: with the old list the session is ended by the phrases, with the empty list it goes on; a program that ended is noticed with an empty list while its pane is still open.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added.

### Evidence pointers

tests/unit/old-screen-phrases-migration.test.ts, tests/integration/new-agent-empty-screen-phrases.test.ts, tests/integration/screen-words-do-not-end-a-session.test.ts. On a real tmux, for a stand-in of each of the three programs: with the old list the session is ended by the phrases, with the empty list it goes on; a program that ended is noticed with an empty list while its pane is still open.

### Seen before

- **Searched:** every place that writes or reads the list, the history of the rule since the first version, open pull requests, and what notices the end of a session.
- **Found:** the phrases came with the very first version, when only the window was checked. Five days later a check of the program itself was added. Since then the phrases catch no end that this check does not catch.
- **Found beside it:** the setup guide shows the same list, so an agent set up through the guide would have got it again. It is empty there now too.
- **Reused:** the settings step of the update, and the check that is there. No new check.
- **Honest limit:** a program that shows such a phrase, stays open and is of no more use is no longer closed at once. It stays until the rule for idle sessions or the age limit closes it.

### Constitution check

One completed run, 113 standards, four possible points, all answered.

- **Can a list that somebody changed still end a session by words?** Yes. That list is a choice of its owner and an owner's choice is kept. What this change takes away is that every agent got such a list without asking
- **Are displayed words proof that work has finished?** No, and that is why the standard list is empty now. The end of a program is noticed by a check of the program itself, which was there already
- **Why does the window of thirty lines stay?** It belongs to the look at the screen, which only a changed list still uses. With the empty list nothing is looked for in it
- **Who may change these settings?** The owner of the agent, as before; the update touches only a list that is exactly the old standard, and it concerns the sessions of that one agent

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole difference on 26 December 2026.

**Verdict:** PASS on the code

1. Only a list with exactly the old three phrases in their order is emptied. All five places wrote them in that order, and a list somebody touched stays.
2. Nobody else depends on the list, and the check of the program comes before the look at the screen, so a real end is still seen.
3. An empty list instead of a removed field is right, because an older version may read the settings again.
4. One half sentence was asked for and stands in the record: the new settings count from the start of the server after the update.

Tier 1. Runtime file: src/core/Config.ts, src/core/PostUpdateMigrator.ts, src/commands/init.ts, src/commands/setup.ts, .claude/skills/setup-wizard/SKILL.md. Test file: tests/unit/old-screen-phrases-migration.test.ts, tests/integration/new-agent-empty-screen-phrases.test.ts, tests/integration/screen-words-do-not-end-a-session.test.ts.

- **Harm removed.** Every agent was set up with three standard phrases. When one of them stood on the last thirty lines of a session, the session was ended as finished, also when it had only read the phrase in a file or was still working. Read in the code on 26 December 2026; reported once before; not counted since.
- **Smallest change.** New agents get an empty list, and the update empties the list of an agent that still has exactly the old three.
- **Left out on purpose.** A list that somebody changed stays and works as before. How a session is watched and ended is not touched: a program that ended is still noticed, and a job that runs in an open window still ends by its own mark.
- **Over-block and under-block.** Over-block: none, the change ends fewer sessions. Under-block: a program that stays open after its last word is closed later, by the idle rule or the age limit.
- **Failure.** If the settings cannot be read, the update reports it as before and changes nothing. If the update does not run, the agent keeps the old list and works as before. The new settings count from the start of the server after the update.
- **Does the server wait?** None. One comparison at an update.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine empties its own settings with its own update. Nothing is sent between machines. The new settings count from the server start that follows the update.
- **External surfaces.** Nothing on a page or in a message. The setup guide and the settings file show an empty list.
- **Rollback.** Revert the change. Settings that were emptied stay empty and are harmless. An agent that wants the old phrases can write them into its list.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that writes or reads the list, the history of the rule since the first version, open pull requests, and what notices the end of a session.
- **Found:** the phrases came with the very first version, when only the window was checked. Five days later a check of the program itself was added. Since then the phrases catch no end that this check does not catch.
- **Found beside it:** the setup guide shows the same list, so an agent set up through the guide would have got it again. It is empty there now too.
- **Reused:** the settings step of the update, and the check that is there. No new check.
- **Honest limit:** a program that shows such a phrase, stays open and is of no more use is no longer closed at once. It stays until the rule for idle sessions or the age limit closes it.

### Constitution check

One completed run, 113 standards, four possible points, all answered.

- **Can a list that somebody changed still end a session by words?** Yes. That list is a choice of its owner and an owner's choice is kept. What this change takes away is that every agent got such a list without asking
- **Are displayed words proof that work has finished?** No, and that is why the standard list is empty now. The end of a program is noticed by a check of the program itself, which was there already
- **Why does the window of thirty lines stay?** It belongs to the look at the screen, which only a changed list still uses. With the empty list nothing is looked for in it
- **Who may change these settings?** The owner of the agent, as before; the update touches only a list that is exactly the old standard, and it concerns the sessions of that one agent

### Framework generality

The list and the check are the same for claude-code, codex-cli, gemini-cli and every other framework. The real-terminal test runs once for each of the three.

## Member: Working projects fold in the inbox

- **Harm:** the Inbox view was built to fold work that runs by itself. A project with one finished card, or with a point that the owner judges at the very end, was treated as if it waited for the owner now. Most working projects have one or the other, so hardly any chat was folded and the list was as long as before.
- **Smallest change:** two conditions in the one line of the server that decides it, and one helper that says whose turn a point is. The page had its own copy of the same rule; it is removed, and the page reads the answer of the server.
- **Left out on purpose:** any change of the buttons, of the view that opens first, and of what counts as working or waiting.

### Summary of the change

canFold in workProjectsRoutes.ts, together with the small helper agentsTurn, looks at the lane of each card and at whether other points of the project are open. inboxSections in chats-model.js reads chatActivity and no longer repeats the rule.

### Decision-point inventory

Does this project wait for the owner now? Decided once, on the server, from its cards, its points, the owner request and the pause. The text of a message never decides it.

### 1. Over-block

A project with any open card stays in the ordinary list, also when the card is with the agent. That is the side on which a mistake costs only a little space.

### 2. Under-block

A point for the owner can become the last one between two checks. The project is then folded until the page reads the list again, at most half a minute after the server knows it.

### 3. Level-of-abstraction fit

Simplest sound route: the server, which has the whole project; the page sees only a part of its cards.

### Framework generality

The inbox folds the chats that run without the owner behind two counted buttons. A finished card or a last point for the owner kept working projects out of both. Now a finished card no longer does, and a last point only when nothing else is left. An open card still keeps a project in the ordinary list. A point the agents must finish first no longer counts as the owner's turn.

### 4. Signal and authority

Agent proposes, operator approves: the view decides nothing and answers nothing. Each chat, card and approval works exactly as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The cards and the strip Needs you are untouched. On the Projects page the sentence beside a closed Finish changes in one state: the agents still owe their part of the only point left. Finish itself is never opened by this change.

### 6. External surfaces

The page Conversations of the dashboard, only the view Inbox, and only which chats stand behind its buttons.

### 6b. Operator-surface quality

No button or colour changes, and the only new words are the reason beside a closed Finish. The two folded buttons now hold the chats they were made for. A question for the owner still stands on top, and its chat stays under Recent. Agent proposes, operator approves: the view decides nothing.

### 6c. Delight the user

A person opens the page and sees at one glance how much runs without them.

1. Clear visual hierarchy: Needs you first, then the Chief of Staff, then the three buttons with their numbers.
2. One obvious next action: the question on top; the folded buttons are quiet.
3. Calm spacing and type: nothing on the page is drawn differently.
4. No internal ids or raw formatting: titles, counts and times only.
5. On a phone each button is 44 pixels high, and every folded chat is found with one tap on its button and one on its row.

The pictures show invented conversations.

The inbox as it opens. Phone

- Before: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/before-1-folded-390.png

![Before: The inbox as it opens. Phone](shots/working-projects-fold-in-the-inbox/before-1-folded-390.png)

- After: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/after-1-folded-390.png

![After: The inbox as it opens. Phone](shots/working-projects-fold-in-the-inbox/after-1-folded-390.png)

The inbox as it opens. Computer

- Before: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/before-1-folded-1280.png

![Before: The inbox as it opens. Computer](shots/working-projects-fold-in-the-inbox/before-1-folded-1280.png)

- After: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/after-1-folded-1280.png

![After: The inbox as it opens. Computer](shots/working-projects-fold-in-the-inbox/after-1-folded-1280.png)

The inbox with Working and Waiting tapped open. Phone

- Before: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/before-2-opened-390.png

![Before: The inbox with Working and Waiting tapped open. Phone](shots/working-projects-fold-in-the-inbox/before-2-opened-390.png)

- After: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/after-2-opened-390.png

![After: The inbox with Working and Waiting tapped open. Phone](shots/working-projects-fold-in-the-inbox/after-2-opened-390.png)

The inbox with Working and Waiting tapped open. Computer

- Before: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/before-2-opened-1280.png

![Before: The inbox with Working and Waiting tapped open. Computer](shots/working-projects-fold-in-the-inbox/before-2-opened-1280.png)

- After: upgrades/side-effects/shots/working-projects-fold-in-the-inbox/after-2-opened-1280.png

![After: The inbox with Working and Waiting tapped open. Computer](shots/working-projects-fold-in-the-inbox/after-2-opened-1280.png)

### 7. Multi-machine posture

The project list is read as today, over all machines that answer. When a machine or the board did not answer, no chat is folded, as before. Only the owner gets project rows, so a member or guest of the team sees no fold.

### 8. Rollback cost

Reverting the commit brings the stricter rule back; nothing stored has to be changed.

### Conclusion

More of the work that runs by itself is folded, and the owner sees a project again as soon as it is their turn. After the installation the page is opened once at phone width, read only. Working and Waiting must open with a tap, every project chat must be found in two taps, and a chat with a question for the owner under either button is a fault.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored.

### Evidence pointers

tests/unit/work-projects-read.test.ts, tests/unit/console-chats-model.test.ts, tests/integration/cos-measured-restore.test.ts, tests/e2e/work-door-project-rows-alive.test.ts. After the installation the page is opened once at phone width, read only. Working and Waiting must open with a tap, every project chat must be found in two taps, and a chat with a question for the owner under either button is a fault.

### Seen before

- **Read on the code:** the project list hands over cards with their lane, and the lane Done means finished. The rule counted every card.
- **Read on the code:** a point the owner judges at the end is open from the first day of a project. The rule counted it on every day.
- **Read on the code:** when only that point is left, the answer does not yet say that the project waits for the owner, as long as the last check still reads "moving". So that state has its own condition and stays in sight.
- **Read on the code:** a note "waiting on us until" names one point and a day. The list still counted that point as the owner's turn. It no longer does. When the day has passed, the note no longer counts and the point is the owner's again.
- **Limit:** any open card keeps a project in the ordinary list, also one the agent carries. The card itself does not say reliably enough that nothing in it will ask the owner, so the rule stays careful here.
- **Limit:** a project the Chief of Staff does not follow gets no mark and stays under Recent, as before.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named one point; it is answered here.

- **An open card keeps a project in sight although the agent may carry it.** Right about the words, and the words are changed: the text no longer says that only the owner's turn keeps a project in the list. The rule stays as it is on purpose. A card can turn into a question at any moment, and a project that stays in sight for nothing costs one line, while a hidden question costs the answer. The limit is named in the record.

### Second-pass review

**Reviewer:** Ladder Operations, who did not write the code.

**Verdict:** CODE PASS on 27 December 2026 on head 2b21f04af51a12b170a9740755804bdaa8346ccd, by reading the whole difference; the next head b0a185378db3a7ac519af02e998bb72e16783e8d passed on the same day after a reading of everything that was added.

1. Archived cards never reach the rule. When the board or the project list could not be read completely, the page folds nothing, as before.
2. Two rows for one chat still decide nothing. A point that agents measure counts as open until it is met.
3. The request to the owner, the pause and a hold still keep the project in sight. The rule stands in one place.
4. The builder checked whether the answer already says that the project waits for the owner when only the owner's point is left. It does not while the last check reads "moving", so the state has a condition of its own and a case.
5. **Pictures reviewed (c3-foldrule):** before-1-folded-390.png, before-1-folded-1280.png, after-1-folded-390.png, after-1-folded-1280.png, before-2-opened-390.png, before-2-opened-1280.png, after-2-opened-390.png, after-2-opened-1280.png, on 27 December 2026, opened by the reviewer, Ladder Operations: nothing is cut off or overlaps, the same seven chats stand in both, the mark for unread messages moves with its chat, and every opened group lists what its number says.
6. On the second head: a point is the owner's again as soon as they checked it or the day of the note has passed. Finish stays closed with our reason, and a note on one point leaves another point theirs. The page file is unchanged, so the pictures stand.

Tier 1. Runtime file: src/server/workProjectsRoutes.ts, dashboard/console/chats-model.js. Test file: tests/unit/work-projects-read.test.ts, tests/unit/console-chats-model.test.ts, tests/integration/cos-measured-restore.test.ts, tests/e2e/work-door-project-rows-alive.test.ts.

- **Harm removed.** The Inbox view was built to fold work that runs by itself. A project with one finished card, or with a point that the owner judges at the very end, was treated as if it waited for the owner now. Most working projects have one or the other, so hardly any chat was folded and the list was as long as before.
- **Smallest change.** Two conditions in the one line of the server that decides it, and one helper that says whose turn a point is. The page had its own copy of the same rule; it is removed, and the page reads the answer of the server.
- **Left out on purpose.** Any change of the buttons, of the view that opens first, and of what counts as working or waiting.
- **Over-block and under-block.** Over-block and under-block: which chat is folded.
- **Failure.** If the project list does not answer, is incomplete or comes from an older server, no chat is folded, as before. Two rows for one chat decide nothing.
- **Does the server wait?** No wait is added and none is changed. The page reads the project list it already reads.
- **Layer and authority.** Agent proposes, operator approves: the view decides nothing and answers nothing. Each chat, card and approval works exactly as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The project list is read as today, over all machines that answer. When a machine or the board did not answer, no chat is folded, as before. Only the owner gets project rows, so a member or guest of the team sees no fold.
- **External surfaces.** The page Conversations of the dashboard, only the view Inbox, and only which chats stand behind its buttons.
- **Rollback.** Reverting the commit brings the stricter rule back; nothing stored has to be changed.
- LIVE: on with the installation

### Seen before

- **Read on the code:** the project list hands over cards with their lane, and the lane Done means finished. The rule counted every card.
- **Read on the code:** a point the owner judges at the end is open from the first day of a project. The rule counted it on every day.
- **Read on the code:** when only that point is left, the answer does not yet say that the project waits for the owner, as long as the last check still reads "moving". So that state has its own condition and stays in sight.
- **Read on the code:** a note "waiting on us until" names one point and a day. The list still counted that point as the owner's turn. It no longer does. When the day has passed, the note no longer counts and the point is the owner's again.
- **Limit:** any open card keeps a project in the ordinary list, also one the agent carries. The card itself does not say reliably enough that nothing in it will ask the owner, so the rule stays careful here.
- **Limit:** a project the Chief of Staff does not follow gets no mark and stays under Recent, as before.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named one point; it is answered here.

- **An open card keeps a project in sight although the agent may carry it.** Right about the words, and the words are changed: the text no longer says that only the owner's turn keeps a project in the list. The rule stays as it is on purpose. A card can turn into a question at any moment, and a project that stays in sight for nothing costs one line, while a hidden question costs the answer. The limit is named in the record.

### Framework generality

The inbox folds the chats that run without the owner behind two counted buttons. A finished card or a last point for the owner kept working projects out of both. Now a finished card no longer does, and a last point only when nothing else is left. An open card still keeps a project in the ordinary list. A point the agents must finish first no longer counts as the owner's turn.
