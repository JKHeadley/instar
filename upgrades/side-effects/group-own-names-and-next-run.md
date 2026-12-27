# Side-Effects Review — Group: the next change starts at once and conversations carry their own names

**Version / slug:** `group-own-names-and-next-run`

**Change class:** correction — corrects: observed: on 27 December 2026 the next change went to the test machine 22.5 seconds after a landing, because its load report still read saturated; on 27 December 2026 the list of conversations by project showed titles of projects as names of conversations — surface: the time between a landing and the start of the next test run and the list of conversations and the search of the dashboard and the phone app

1. **Harm, one per member:** (1) Right after a landing the next change goes to the machine that has just finished its tests. On 27 December 2026 this took 22.5 seconds once, because the load report of that machine still read "saturated" from the run that had just ended. At most other landings of that day it took about one second. (2) A person who looks for a conversation by its name does not find it, because the list shows another one: the title of its project. Seen on 27 December 2026 in the list by project, for conversations that are not on the first page.
2. **Smallest change:** (1) The exception for the 90 seconds after an own run now also counts a report whose newest sample shows no signal at all, and the line in the record names the signals. LIVE: on with the installation. (2) One file goes, and no new read, setting or stored name comes: the answer with the projects also carries the name of the conversation. LIVE: on with the installation.
3. **Left out:** (1) The limits of the load report, the 90 seconds and the question to the machine itself. That the list was empty in the observed case is not proved; the record did not name the signals until now. (2) A conversation whose name no machine knows is called “Unnamed conversation” until its name is known. The Work page goes on showing the recorded title of a project, because there it is its own.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The next change no longer waits for an old load report | group-own-names-and-next-run.md | upgrades/side-effects/own-names-and-next-run.eli16.md |
| The lists and the search use only the name of the conversation itself | group-own-names-and-next-run.md | upgrades/side-effects/own-names-and-next-run.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one gives a machine that is free again its next change and one shows a conversation under its own name, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the load report a revert does. For the names a revert does.

## Side-effects questions

1. **Over-block:** A conversation without a known name shows “Unnamed conversation”, although a title of its project exists; that is the point of the change.
2. **Under-block:** An empty list can also mean that the newest sample could not read the processor; that costs at most one change sent to a machine that is asked for its own state before it takes it. A wrong name that was once stored for a conversation would still be shown.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The machine still decides itself whether it takes a run, and a result is judged as before. The names decide what a row is called, not what may be read or done. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The machine itself still decides whether it takes the run, and short memory keeps it out by its own reading. The list by inbox and by project keeps its folding, sorting and links. An older machine may still send titles as suggestions; the newer page ignores them. The page docs/specs/needs-compact-and-name-fallback.md and its overview say so.
6. **External surfaces:** One line of the local record of the test line has one more field, signals; The rows of the list by project and of the search carry the name of the conversation, in the dashboard and in the phone app.
7. **Multi-machine posture:** The leading machine decides this alone, from the load report the other machine sends anyway. Each machine answers with the names it knows, and a title is taken for a name on none.
8. **Rollback cost:** revert the commit, or one member's files. The old condition of the load report comes back; nothing stored changes. The titles stand as names again; no stored record changes.

## Framework generality

The test line runs without an agent framework, so nothing depends on claude-code, codex-cli, gemini-cli or another one. The names are the same for conversations of claude-code, codex-cli, gemini-cli or another framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The load report: joined with main, all 3189 cases of the 121 named files pass, 2988 unit, 120 integration and 81 end-to-end, none skipped. Without the change exactly the five planned cases fail.
- The names: joined with main, all 2898 cases of the 128 named files pass, 2063 unit, 685 integration and 150 end-to-end; 10 more are switched off in main itself. Without the change exactly the eight planned cases fail.

## 6b. Operator-surface quality

No page changes with the load report. Only the name in a row of the list changes. Agent proposes, operator approves: nothing is approved there, a row only opens a conversation.

## 6c. Delight the user

The person sees the names they gave their conversations.

The pictures come from a real browser with invented content.

The list by project. Computer:

Before: upgrades/side-effects/shots/own-conversation-name/before-names-1280.png
After: upgrades/side-effects/shots/own-conversation-name/after-names-1280.png

The list by project. Phone:

Before: upgrades/side-effects/shots/own-conversation-name/before-names-390.png
After: upgrades/side-effects/shots/own-conversation-name/after-names-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The same load report is read once, as before. The names start nothing; one read of the record of projects goes.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The verdict uses three samples and the signals only the newest; the exception had not allowed for an empty list. A helper had turned titles into names; it goes, with its reads.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the load report; one run for the names), every run completed; every point is answered in the member's record: three points for the load report, all answered in the text, two points for the names, both answered in the text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/own-conversation-name/before-names-1280.png, upgrades/side-effects/shots/own-conversation-name/after-names-1280.png, upgrades/side-effects/shots/own-conversation-name/before-names-390.png, upgrades/side-effects/shots/own-conversation-name/after-names-390.png. Before: two rows carry the titles of their projects, "Repair of the garden gate" and "Order of the tool shed". After: the first shows the own name of the conversation, "Gate and hinges", and the second, whose name is not known, says "Unnamed conversation". Every other row stands where it stood, and nothing is cut off or overlaps at either width.

## Member: A test machine that has just calmed down gets the next change at once

- **Harm:** Right after a landing the next change goes to the machine that has just finished its tests. On 27 December 2026 this took 22.5 seconds once, because the load report of that machine still read “saturated” from the run that had just ended. At most other landings of that day it took about one second.
- **Smallest change:** There is already an exception for this moment: for 90 seconds after our own run on a machine, a report made only of processor signals does not stop the next change. It asked for at least one such signal. Now a report whose newest sample shows no signal at all counts as well. The line in the record also names the signals.
- **Left out on purpose:** The limits of the load report, the 90 seconds and the question to the machine itself stay as they are. A signal list that cannot be read still keeps the machine out.

### Summary of the change

In the 90 seconds after our own run, an empty signal list no longer keeps the machine out.

### Decision-point inventory

May the next change go to a machine whose report reads saturated? Only right after our own run there, only when no other signal than a processor signal shows, and only on a machine whose owner allowed it.

### 1. Over-block

One case less: a machine whose newest sample is calm is no longer left out.

### 2. Under-block

A signal that was in the two samples before and is gone in the newest one is not seen here. Short memory has its own reading over the last three samples and keeps the machine out by itself. A slow answer of its server shows when the machine is asked. The list is also empty when the newest sample could not read the processor at all; then at most one change is sent within the 90 seconds, and the machine still answers for itself first.

### 3. Level-of-abstraction fit

Simplest sound route: One condition changes where the exception stands. No timer, no repeated question and no setting is added.

### Framework generality

The test line runs without an agent framework. Nothing here depends on Claude Code or Codex.

### 4. Signal and authority

No authority changes. The machine itself still decides whether it takes the run, and the result is judged as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The change that goes out is a pull request, never main. The machine is asked for its own state first, so a run that has not quite ended there still says busy.

### 6. External surfaces

None is changed. One line of the local record has one more field, signals.

### 7. Multi-machine posture

The leading machine decides this alone, from the load report the other machine sends anyway. Nothing new goes between machines, and the other machine needs no new version. It applies only to a machine whose owner allowed work while it is busy, and only to pull requests. For a team nothing changes: nobody sees or may do more than before.

### 8. Rollback cost

Reverting brings the old condition back. Nothing stored changes.

### Conclusion

The machine gets its next work when it is free. After the installation, the time from a landing to the start of the next run is read over 30 landings, together with the lines that say that nothing was offered. Expected is no such line with an empty signal list.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no loop and no retry.

### Evidence pointers

tests/unit/localVerify/peerVerifier.test.ts. After the installation, the time from a landing to the start of the next run is read over 30 landings, together with the lines that say that nothing was offered. Expected is no such line with an empty signal list.

### Seen before

- **Searched:** where the pass behind a landing leaves a machine out, how the load report makes its verdict and its signals, every reader of both, and the tests of the exception.
- **Found:** the verdict needs two of the last three samples, the signals are those of the newest sample alone. When a run has just ended, the newest sample can be calm while the verdict still reads saturated. Then the list of signals is empty, and the exception refused.
- **Not proved:** that the list was empty in the observed case. The record did not name the signals. It does now, so the next case shows its reason.
- **Looked at and not taken:** asking the machine again after one or two seconds. Its load report is renewed every 15 seconds, so most of these questions would read the same report.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Judgment within floors.** The 90 seconds are not new and not changed here. They only say how long a report may still show our own run. After them nobody is shut out for good: the machine gets the next change as soon as its own report reads free, and that report is renewed every 15 seconds.
- **Verify the state, not its symbol.** Right that an empty list can also mean that the newest sample could not read the processor. The paper names this. It costs at most one change sent within 90 seconds after our own run, to a machine whose owner allowed work while it is busy. That machine is asked for its own state before it takes the change, and short memory keeps it out by its own reading. An unreadable list still refuses.
- **Structure decides alone only on an exact match.** The check of the load before a run is offered is as it was. This change lets one case more through and shuts nothing out. What it decides is only which second the next test run starts, and the next pass looks again. The record now names the signals, so each such decision can be read afterwards.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole difference against the load report, its signals and both places that ask the exception on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head 82351f5baf01e0091a288cd580bad3f212afdc73

1. It confirmed the reason in the code: the signals are those of the newest sample alone, the verdict needs two of three. A report can therefore read saturated with an empty list. An unreadable list still refuses.
2. It noted that the list is also empty when the newest sample could not read the processor. This costs at most one change sent within 90 seconds after our own run, and the machine is asked for its own state first. The paper now names it.
3. It asked for one look after the installation: the next line that says nothing was offered must name its signals. If they are not empty, the observed case had another reason.

Tier 1. Runtime file: src/localVerify/LocalVerifyService.ts. Test file: tests/unit/localVerify/peerVerifier.test.ts.

- **Harm removed.** Right after a landing the next change goes to the machine that has just finished its tests. On 27 December 2026 this took 22.5 seconds once, because the load report of that machine still read “saturated” from the run that had just ended. At most other landings of that day it took about one second.
- **Smallest change.** There is already an exception for this moment: for 90 seconds after our own run on a machine, a report made only of processor signals does not stop the next change. It asked for at least one such signal. Now a report whose newest sample shows no signal at all counts as well. The line in the record also names the signals.
- **Left out on purpose.** The limits of the load report, the 90 seconds and the question to the machine itself stay as they are. A signal list that cannot be read still keeps the machine out.
- **Over-block and under-block.** Less is held back than before; nothing new is.
- **Failure.** If the machine is busy after all, it says so when it is asked, and the change waits for the next pass, as today. If the signals cannot be read, the machine is left out, as today.
- **Does the server wait?** No. The same report is read once, as before.
- **Layer and authority.** No authority changes. The machine itself still decides whether it takes the run, and the result is judged as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The leading machine decides this alone, from the load report the other machine sends anyway. Nothing new goes between machines, and the other machine needs no new version. It applies only to a machine whose owner allowed work while it is busy, and only to pull requests. For a team nothing changes: nobody sees or may do more than before.
- **External surfaces.** None is changed. One line of the local record has one more field, signals.
- **Rollback.** Reverting brings the old condition back. Nothing stored changes.
- LIVE: on with the installation

### Seen before

- **Searched:** where the pass behind a landing leaves a machine out, how the load report makes its verdict and its signals, every reader of both, and the tests of the exception.
- **Found:** the verdict needs two of the last three samples, the signals are those of the newest sample alone. When a run has just ended, the newest sample can be calm while the verdict still reads saturated. Then the list of signals is empty, and the exception refused.
- **Not proved:** that the list was empty in the observed case. The record did not name the signals. It does now, so the next case shows its reason.
- **Looked at and not taken:** asking the machine again after one or two seconds. Its load report is renewed every 15 seconds, so most of these questions would read the same report.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Judgment within floors.** The 90 seconds are not new and not changed here. They only say how long a report may still show our own run. After them nobody is shut out for good: the machine gets the next change as soon as its own report reads free, and that report is renewed every 15 seconds.
- **Verify the state, not its symbol.** Right that an empty list can also mean that the newest sample could not read the processor. The paper names this. It costs at most one change sent within 90 seconds after our own run, to a machine whose owner allowed work while it is busy. That machine is asked for its own state before it takes the change, and short memory keeps it out by its own reading. An unreadable list still refuses.
- **Structure decides alone only on an exact match.** The check of the load before a run is offered is as it was. This change lets one case more through and shuts nothing out. What it decides is only which second the next test run starts, and the next pass looks again. The record now names the signals, so each such decision can be read afterwards.

### Framework generality

The test line runs without an agent framework. Nothing here depends on Claude Code or Codex.

## Member: A conversation shows its own name, not the title of its project

- **Harm:** a person who looks for a conversation by its name does not find it, because the list shows another one: the title of its project. Seen on 27 December 2026 in the list by project, for conversations that are not on the first page.
- **Smallest change:** more lines go than come. One file goes, and no new read, setting or stored name comes: the answer with the projects also carries the name of the conversation.
- **Left out on purpose:** a conversation whose name no machine knows is called “Unnamed conversation” until its name is known. The Work page goes on showing the recorded title of a project, because there it is the project’s own.

### Summary of the change

workProjectsRoutes.ts carries two texts for each project: the name of its conversation, or nothing, and the title for the Work page. routes.ts and AgentServer.ts use only known names and send no titles as suggestions. chats-model.js takes the loaded name first, then the name from the answer with the projects, then “Unnamed conversation”.

### Decision-point inventory

Which text is a name: only one that is known for exactly this conversation. Which source goes first: the loaded conversation, then the answer with the projects.

### 1. Over-block

A conversation without a known name shows “Unnamed conversation”, although a title of its project exists. That is the point of the change.

### 2. Under-block

A wrong name that was once stored for a conversation would still be shown; this change does not judge stored names.

### 3. Level-of-abstraction fit

Simplest sound route: in the two places that build the lists; no layer between them any more.

### Framework generality

A project and the conversation it belongs to can have different names. The list of conversations showed the title of the project where it had no name of its own at hand.

### 4. Signal and authority

None. The change decides what a row is called, not what may be read or done. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The list by inbox and by project came with a change of the same day and stays as it is. Folding, sorting and links keep their keys.

### 6. External surfaces

The list of conversations, the list by project and the search, in the dashboard and in the phone app.

### 6b. Operator-surface quality

The list has one task: find and open a conversation. The only thing that changes is the name in a row. No number of a record, no route and no name of a setting is on it. Agent proposes, operator approves: nothing is approved here, the row only opens a conversation.

### 6c. Delight the user

The person sees the names they gave their conversations. The pictures come from a real browser with invented projects and conversations.

1. Clear visual hierarchy: the name of the conversation leads the row, as before.
2. One obvious next action: open the conversation.
3. Calm spacing and type: nothing moves.
4. No internal ids or raw formatting: a missing name is said in two words.
5. In a narrow window the names stand in one column and nothing runs out of the page.

Conversations by project

- Before: upgrades/side-effects/shots/own-conversation-name/before-names-1280.png

![Before: Conversations by project](shots/own-conversation-name/before-names-1280.png)

- After: upgrades/side-effects/shots/own-conversation-name/after-names-1280.png

![After: Conversations by project](shots/own-conversation-name/after-names-1280.png)

The same in a narrow window

- Before: upgrades/side-effects/shots/own-conversation-name/before-names-390.png

![Before: The same in a narrow window](shots/own-conversation-name/before-names-390.png)

- After: upgrades/side-effects/shots/own-conversation-name/after-names-390.png

![After: The same in a narrow window](shots/own-conversation-name/after-names-390.png)

### 7. Multi-machine posture

Each machine answers with the names it knows; the names reach the other machines on the way that exists for them. A title is not taken for a name on any machine.

### 8. Rollback cost

Reverting the commit brings back the titles as names. No stored record changes, so nothing has to be repaired.

### Conclusion

A conversation is found under the name it has. The conversations without a name are listed right before and right after the installation. Each one that had a name of its own before and has none after is looked into, whatever the number is.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The helper that made titles into names is gone, with its reads of the record of projects.

### Evidence pointers

tests/e2e/project-roster-inventory-alive.test.ts, tests/integration/telegram-issue-topics-route.test.ts, tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/conversation-fallback-title.test.ts, tests/unit/work-projects-read.test.ts. The conversations without a name are listed right before and right after the installation. Each one that had a name of its own before and has none after is looked into, whatever the number is.

### Seen before

- **One rule everywhere:** the list, both ways of searching and the list by project use only a name that is known for exactly this conversation.
- **Beyond the first page:** the answer with the projects carries the name of the conversation beside the title of the project, so a conversation the page has not loaded yet has its right name at once.
- **The Work page keeps its titles:** where the name of a conversation is not known, the row of its project shows the recorded title, as before, and says beside it that the name is not known.
- **No name known:** the list says “Unnamed conversation”. It does not show a number and does not borrow a title.
- **A name that cannot be read:** the answer says that it is not complete and names what it could not check. The projects stay in it.
- **An older machine beside a newer one:** it may still send titles as suggestions. The newer page ignores them.
- **People of the team who are not the owner** get the same empty list of projects as before.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named two points; each is answered here.

- **Judgment Within Floors, the count after the installation.** Right, and the text was changed for it: a number alone can hide one lost name. The conversations without a name are listed before and after the installation, and each one that had a name of its own before and has none after is looked into, whatever the number is.
- **An Instar Agent Always Serves a Team.** The empty list of projects for people who are not the owner is a rule of the page from before, with its own case. This change neither makes nor widens it. What a member may see of a shared project is a question of its own; changing it here would open names to more people in a change that only corrects a label.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 27 December 2026, read on 5157d1544f2c186ca501807148ebac99c42e9b3a and carried on the same day to aa8e566fef2f7ec92710172e300a07bd1d52341b, which differs in two test lines

- First reading: the title of a project had also gone from its row on the Work page when the name of the conversation was unknown. That title is the project’s own, so it stays there now; only the conversation does not borrow it any more.
- Found while preparing the runs: one case of the whole server still expected the borrowed title. It now holds both texts beside each other, the name of the conversation and the title of the project.
- **Pictures reviewed (c1-ownname):** before-names-1280.png, before-names-390.png, after-names-1280.png, after-names-390.png; opened by the reviewer, echo-ladder-operations, not the author, on 27 December 2026: before, two rows show titles of projects; after, one shows its own name and one “Unnamed conversation”; nothing is cut off, all other rows are the same, only invented data.

Tier 1. Runtime file: src/server/workProjectsRoutes.ts, src/server/routes.ts, src/server/AgentServer.ts, src/server/conversationFallbackTitle.ts (removed), dashboard/console/chats-model.js, dashboard/console/topic-names.js, docs/specs/needs-compact-and-name-fallback.md, docs/specs/needs-compact-and-name-fallback.eli16.md. Test file: tests/e2e/project-roster-inventory-alive.test.ts, tests/integration/telegram-issue-topics-route.test.ts, tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/conversation-fallback-title.test.ts, tests/unit/work-projects-read.test.ts.

- **Harm removed.** A person who looks for a conversation by its name does not find it, because the list shows another one: the title of its project. Seen on 27 December 2026 in the list by project, for conversations that are not on the first page.
- **Smallest change.** More lines go than come. One file goes, and no new read, setting or stored name comes: the answer with the projects also carries the name of the conversation.
- **Left out on purpose.** A conversation whose name no machine knows is called “Unnamed conversation” until its name is known. The Work page goes on showing the recorded title of a project, because there it is the project’s own.
- **Over-block and under-block.** Over-block and under-block: which names are shown.
- **Failure.** A failed look at a name leaves the name open and marks the answer as not complete. It never puts another text in its place.
- **Does the server wait?** Nobody waits. The names come with an answer the page already asks for.
- **Layer and authority.** None. The change decides what a row is called, not what may be read or done. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine answers with the names it knows; the names reach the other machines on the way that exists for them. A title is not taken for a name on any machine.
- **External surfaces.** The list of conversations, the list by project and the search, in the dashboard and in the phone app.
- **Rollback.** Reverting the commit brings back the titles as names. No stored record changes, so nothing has to be repaired.
- LIVE: on with the installation

### Seen before

- **One rule everywhere:** the list, both ways of searching and the list by project use only a name that is known for exactly this conversation.
- **Beyond the first page:** the answer with the projects carries the name of the conversation beside the title of the project, so a conversation the page has not loaded yet has its right name at once.
- **The Work page keeps its titles:** where the name of a conversation is not known, the row of its project shows the recorded title, as before, and says beside it that the name is not known.
- **No name known:** the list says “Unnamed conversation”. It does not show a number and does not borrow a title.
- **A name that cannot be read:** the answer says that it is not complete and names what it could not check. The projects stay in it.
- **An older machine beside a newer one:** it may still send titles as suggestions. The newer page ignores them.
- **People of the team who are not the owner** get the same empty list of projects as before.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named two points; each is answered here.

- **Judgment Within Floors, the count after the installation.** Right, and the text was changed for it: a number alone can hide one lost name. The conversations without a name are listed before and after the installation, and each one that had a name of its own before and has none after is looked into, whatever the number is.
- **An Instar Agent Always Serves a Team.** The empty list of projects for people who are not the owner is a rule of the page from before, with its own case. This change neither makes nor widens it. What a member may see of a shared project is a question of its own; changing it here would open names to more people in a change that only corrects a label.

### Framework generality

A project and the conversation it belongs to can have different names. The list of conversations showed the title of the project where it had no name of its own at hand.
