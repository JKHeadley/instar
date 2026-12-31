# Side-Effects Review — Group: more project chats open at once, and work goes on after a usage limit

**Version / slug:** `group-chats-in-sight-work-goes-on`

**Change class:** correction — corrects: observed: On 30 December 2026 the server log said repeatedly that chats of the projects of the owner were left out of the first list an app reads.; A running Antigravity session was stopped by its usage limit in the middle of its work and stood still for hours after the limit was over. — surface: the chat list in the iPhone and Mac app and work that a usage limit stopped goes on by itself when the limit is over

1. **Harm, one per member:** (1) The first page of the chat list brings the chats of the projects along. Long last messages used up the room for them. Chats that found no room were missing under their project until the person scrolled down to them, and the answer did not say that anything was missing. (2) A session that reaches its usage limit in the middle of its work stops and waits. When the limit is over, nobody tells it, and it stands still until somebody writes to it.
2. **Smallest change:** (1) The rows beside the first page carry the beginning of the last message instead of all of it, the own chat of each project comes first, and the answer says for each project how many chats are missing. LIVE: on with the installation; the builder then reads how many project chats the log still names as left out. (2) The server looks once a minute anyway whether a limit is over. It now also types one line into each running session that this limit stopped: "The usage limit is over, please go on." LIVE: with the installation; the first real case after it is looked at.
3. **Left out:** (1) The first page itself with its whole last messages, a browser, the own read of the agent, the order of the list, who may see which chat, and the switch that exists. No new page. (2) Only Antigravity sessions that belong to a conversation are reached. A scheduled job is not reached. Codex gets its own small change. A person gets no message about it.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| More chats of a project come with the first page of the app | group-chats-in-sight-work-goes-on.md | upgrades/side-effects/chats-in-sight-work-goes-on.eli16.md |
| A session stopped by its usage limit goes on when the limit is over | group-chats-in-sight-work-goes-on.md | upgrades/side-effects/chats-in-sight-work-goes-on.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one small daily gap, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the project chats no setting is added; the switch that exists turns these rows off. For the usage limit no setting is added.

## Side-effects questions

1. **Over-block:** A last message of more than 60 characters is cut in these rows, also when there would have been room for all of it. The whole message is one tap away. A session that is paused by its owner, has an open menu or has worked since its limit gets nothing. If the pause cannot be read, it is looked at again a minute later.
2. **Under-block:** Chats that only another computer holds come with the page of that computer, as before, and are not counted as missing here. If the log of a session cannot be read, it is not woken, and the server log says so. A session that had finished its task and met the limit with a last small request gets the line too; that costs one short turn.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Who may see a chat is checked before a row or a number is made, as before. The typed line states a fact and asks to go on; it gives no task and no permission, and the server notes it as its own line. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If these rows cannot be put together, the first page is sent without them, as before. An old limit read again after a restart is now counted from the time in its own line and no longer blocks the account anew.
6. **External surfaces:** The chat list in the iPhone and Mac app; its answer has one more field with the number of missing chats; One line typed into a session of our own; nothing goes to a person or to another agent.
7. **Multi-machine posture:** Each computer puts only the chats it holds itself beside the first page and counts only those as missing. No other computer is asked anything new. A running session and its log live on one computer, and the server of that computer wakes it.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the chat list carries whole last messages again. Nothing is stored. After a revert a stopped session waits for a message again. Nothing is stored.

## Framework generality

The chat list belongs to the server and is the same for every agent program. The line after a usage limit is for Antigravity sessions; Codex writes other logs and gets its own small change.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the four planned cases fail, each on its assertion. With it all 1828 cases of the 93 named files pass, none skipped.
- Without the change exactly 8 of the 11 new cases fail; the other three must hold already today. With it all 11 pass, and the 92 test files that read whole folders pass on Linux; two cases in them were left out there. The server has not yet been seen waking a session by itself after a real limit.

## 6b. Operator-surface quality

The chat list in the app shows more rows; its layout stays as it is. No page for the usage limit changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The chat list adds no timer and no request. The usage limit is looked at once a minute as before. If the account refuses again at once, the pause before the next line grows from ten minutes to five hours.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - More chats of a project come with the first page of the app: 2026-12-29 #5651 "The first page of the app brings more chats of your projects"; 2026-12-29 #5644 "Old chats of the agent can stand in one folded section"; 2026-12-28 #5623 "Chats can stand under their project, and the owner decides".
  - A session stopped by its usage limit goes on when the limit is over: 2026-12-26 #5365 "A message after a usage limit starts the conversation again"; 2026-12-26 #5341 "A restart that could not stop the old session is not reported as done"; 2026-12-26 #5365 "Group: a message after a usage limit starts the conversation again".
- **Differs:** Chats without room were named only in the log; now they carry less text and the answer counts those that are missing. A message held back during a limit was delivered afterwards already; a session that was running when the limit came was left out.

## Constitution check

Checked for each change by 30 December 2026 (one check for the project chats; one check for the usage limit), every run completed; every point is answered in the member's record: One completed check for the project chats with three points, all answered; none changed the code, One completed check for the usage limit with eight findings, all answered; four made the text more exact.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: More chats of a project come with the first page of the app

- **Harm:** The first page of the chat list brings the chats of the owner’s projects along, so that each project is complete at once. Long last messages used up the room for them. Chats that found no room were missing under their project until the person scrolled down to them, and the answer did not say that anything was missing. On 30 December 2026 the server log said so many times during the day.
- **Smallest change:** the rows beside the first page carry the beginning of the last message instead of all of it, the own chat of each project comes first, and the answer says for each project how many chats are missing.
- **Left out on purpose:** the first page itself, which carries whole last messages as before, a browser, the agent’s own read, the order of the list, who may see which chat, and the switch that exists. No new setting and no new page.

### Summary of the change

mobileConversationRoutes.ts gets the function shortPreview(), one place that decides whether the reader is the paired app of the owner, a new order of the rows, and the count for each project. The guide text for agents says what the rows carry and what the count means.

### Decision-point inventory

Which chats come beside the first page, and in which order? The project record, the time of the last message and a fixed limit decide it. No judgment is made and no model is asked.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

When there are more project chats than fit, some are still left out. They are now named by their number, and they come with the later pages.

### 3. Level-of-abstraction fit

Simplest sound route: the rows are made in one place on the server for every app, so the rule stands there.

### Framework generality

The list belongs to the server and is the same for every program a session runs in.

### 4. Signal and authority

No new authority. The check who may see a chat comes before a row or a number is made, as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

The number of unread chats, the place in the list and the pinned chats are unchanged. A folded chat never belongs to a project, so none comes back into sight. An app that does not know the new field ignores it.

### 6. External surfaces

The chat list in the iPhone and Mac app.

### 7. Multi-machine posture

Each machine puts only the chats it holds itself beside the first page, as before, and counts only those as missing. A chat that only another machine holds comes with its own page. No other machine is asked anything new.

### 8. Rollback cost

Revert the commit. Nothing is stored, so nothing has to be undone. The switch that exists turns these rows off without a new version.

### Conclusion

The change touches only what one answer carries. Rights, stored records and decisions stay as they were. To be looked at after the installation: the builder reads on 4 January by 18:00 Pacific how many project chats the log still names as left out. App Performance counts after the installation whether the list takes longer than before.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is kept. Each answer is made anew.

### Evidence pointers

tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts. To be looked at after the installation: the builder reads on 4 January by 18:00 Pacific how many project chats the log still names as left out. App Performance counts after the installation whether the list takes longer than before.

### Seen before

- **Searched:** the code that puts project chats beside the first page, every reader of those rows, the apps that draw them, the open changes on the same file, and the description of the feature.
- **Found:** the earlier change that brought these rows along set the limits. It only wrote to the log when chats found no room. This change extends it and adds no second way.
- **No other open change** repairs this.

### Constitution check

One completed run on the constitutional record on 31 December 2026 at 06:21 Pacific, 113 standards, 3 possible points, all answered here:

- **A fixed end after 60 characters (Judgment Within Floors):** an app reads this list again and again. A cut that follows the free room would give the same chat other words whenever another chat comes or goes. A fixed end always gives the same words, on every page and for a pinned chat. The exact number is a choice for one line of a list, not a law: it hides no chat and refuses nothing, and the whole message is one tap away. A few characters more would work as well, and would leave room for fewer chats.
- **A fixed number of extra chats (Judgment Within Floors):** the first answer has to stay small, because a phone reads it often and also on a slow connection. That limit existed before, and this change raises it. A chat that finds no room is not lost: it comes with the later pages, and the answer now says for each project how many are missing. Before this change nobody was told.
- **Only the chats of the answering machine are counted (Always a Multi-Machine Entity):** the count speaks only of this machine’s chats, and the guide for agents says so in these words. It never calls a project complete. Chats that only another machine holds come with that machine’s own page, as before, and the answer names a machine that did not reply. One count over all machines would make the first page wait for each of them, and this list must open at once.

### Second-pass review

**Reviewer:** App Performance (the code) and Topic Management (which chats are shown), two sessions that did not write the change, on 31 December 2026.

**Verdict:** PASS

1. The same function cuts the text beside the first page, on later pages and for a pinned chat outside the page. The page itself keeps the whole text.
2. The own chat of a project comes first, then the others, newest first. Each chat that is left out is counted once, also one that is not read yet.
3. The check who may see a chat comes before the row and before the number. Only the paired app of the owner reaches this part.
4. More rows beside the page bring no folded chat back into sight, because a chat under a project is never folded.
5. Both reviewers found one sentence in the guide text that was not true in every case: without the field the list was called complete, also when no projects were known. The sentence was changed after their reading. No line of code or test changed with it.
6. The answer takes slightly longer to make, because it carries more rows, and it is smaller than before. App Performance has seen the measurement and agreed.
7. The reviewers ran no test files. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/server/mobileConversationRoutes.ts, src/data/awareness/project-chats-first-page.md. Test file: tests/integration/mobile-native-conversations-gaps.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts.

- **Harm removed.** The first page of the chat list brings the chats of the owner’s projects along, so that each project is complete at once. Long last messages used up the room for them. Chats that found no room were missing under their project until the person scrolled down to them, and the answer did not say that anything was missing. On 30 December 2026 the server log said so many times during the day.
- **Smallest change.** The rows beside the first page carry the beginning of the last message instead of all of it, the own chat of each project comes first, and the answer says for each project how many chats are missing.
- **Left out on purpose.** The first page itself, which carries whole last messages as before, a browser, the agent’s own read, the order of the list, who may see which chat, and the switch that exists. No new setting and no new page.
- **Over-block and under-block.** A last message of more than 60 characters is cut in the list, also when there would have been room for all of it.
- **Failure.** If these rows cannot be put together, the first page is sent without them, as before. The guide of the agent says that the list may then be incomplete.
- **Does the server wait?** No new wait and no request to another machine.
- **Layer and authority.** No new authority. The check who may see a chat comes before a row or a number is made, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine puts only the chats it holds itself beside the first page, as before, and counts only those as missing. A chat that only another machine holds comes with its own page. No other machine is asked anything new.
- **External surfaces.** The chat list in the iPhone and Mac app.
- **Rollback.** Revert the commit. Nothing is stored, so nothing has to be undone. The switch that exists turns these rows off without a new version.
- LIVE: on with the installation

### Seen before

- **Searched:** the code that puts project chats beside the first page, every reader of those rows, the apps that draw them, the open changes on the same file, and the description of the feature.
- **Found:** the earlier change that brought these rows along set the limits. It only wrote to the log when chats found no room. This change extends it and adds no second way.
- **No other open change** repairs this.

### Constitution check

One completed run on the constitutional record on 31 December 2026 at 06:21 Pacific, 113 standards, 3 possible points, all answered here:

- **A fixed end after 60 characters (Judgment Within Floors):** an app reads this list again and again. A cut that follows the free room would give the same chat other words whenever another chat comes or goes. A fixed end always gives the same words, on every page and for a pinned chat. The exact number is a choice for one line of a list, not a law: it hides no chat and refuses nothing, and the whole message is one tap away. A few characters more would work as well, and would leave room for fewer chats.
- **A fixed number of extra chats (Judgment Within Floors):** the first answer has to stay small, because a phone reads it often and also on a slow connection. That limit existed before, and this change raises it. A chat that finds no room is not lost: it comes with the later pages, and the answer now says for each project how many are missing. Before this change nobody was told.
- **Only the chats of the answering machine are counted (Always a Multi-Machine Entity):** the count speaks only of this machine’s chats, and the guide for agents says so in these words. It never calls a project complete. Chats that only another machine holds come with that machine’s own page, as before, and the answer names a machine that did not reply. One count over all machines would make the first page wait for each of them, and this list must open at once.

### Framework generality

The list belongs to the server and is the same for every program a session runs in.

## Member: A session stopped by its usage limit goes on when the limit is over

- **Harm:** a session that hits its usage limit in the middle of its work stops and waits. When the limit is over, nobody tells it. It stands still until somebody writes to it. Seen: one session stood still for hours after its limit had ended.
- **Smallest change:** the server looks once a minute anyway whether a limit is over. It now also looks at the running sessions, and types one line into those that this limit stopped. Whether a session stands still is read from its own log, so no new store and no setting is needed.
- **Left out on purpose:** Only Antigravity sessions that belong to a conversation are reached. A scheduled job has no such log on record and is not reached. Codex does nothing by itself after a limit either; a trial showed that, and it gets its own small change. A person gets no message about it.

### Summary of the change

A running Antigravity session that its usage limit stopped stood still until somebody wrote to it. It now gets one typed line when the limit is over. An old limit read again after a restart no longer blocks anew. Tier 1.

### Decision-point inventory

- wake a stopped session — invariant; basis: enumerable-domain; evidence: four facts are read, and all must hold: the limit is over, the last limit in the log is newer than the last turn, the owner has not paused the conversation, no menu is open.
- pause between two lines — invariant; basis: external-constraint; evidence: the provider can still refuse while a reading says there is room, so the pause starts at ten minutes and doubles. It ends at five hours, the length the program already assumes for a limit that names no end.

### A limit in the middle of the work

A session is halfway through a long task when its usage limit is reached. The limit ends in the night. The session gets the line "The usage limit is over, please go on." and goes on. It gets that line once for this limit.

### 1. Over-block

A session that is paused by its owner, has an open menu, or has worked since its limit gets nothing. If the pause cannot be read, it gets nothing either, and is looked at again a minute later.

### 2. Under-block

If the log of a session cannot be read, it is not woken, and the server log says so. After a restart of the server the length of the pause between two lines is forgotten, so one line can come earlier than planned. A session that had finished its task and met the limit with a last small request gets the line too; that costs one short turn.

### 3. Level-of-abstraction fit

In the place that already acts when a limit is over. It uses the same reading of the limit, the same way to type a line for a session, and the same question whether the owner has paused the conversation.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

After a restart the server reads the whole log again. An old line that says "resets in 44 minutes" used to block the account anew, counted from the restart. The end is now counted from the time in that line, so an old limit no longer comes back.

### 6. External surfaces

One line typed into a session of our own. It states a fact and asks to go on; it gives no new task and no permission, and the server notes it as its own line and not as the line of a person. Nothing goes to a person or to another agent.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; one line is typed into a session

### 7. Multi-machine posture

Machine-local by design: machine-local-justification: hardware-bound-resource. A running session and its log live on one computer, and the server of that computer wakes it.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-31, on the whole text without the numbers of the test runs: 8 findings. Four made the text more exact, none changed a line of the program.

- Framework-Agnostic, Codex stands still after a limit too: true. The two programs write different logs, so Codex gets its own small change behind this one. The text now says so.
- Verify the State, a finished session can look like a stopped one: true in one rare case. It then gets one line and answers with one short turn. The text now names it.
- Session Input Is a Principal, who speaks in the typed line: the line states a fact and asks to go on. It gives no task and no permission, and the server notes it as its own. The text now says so.
- Judgment Within Floors, where the five hours come from: the reason in the text was wrong, because longer limits exist. Five hours is what the program already assumes when a limit names no end. Corrected.
- Ownership-Gated Side Effects, a conversation that has moved to another computer: only a session that still runs on this computer can get the line. After a move the old one is closed, and until then its tools are refused.
- No Unbounded Loops, no last try: chosen on purpose. After a day of refusals the work still waits. The pause grows to five hours, and a session that is ended or paused gets nothing.
- Simplest Robust Route, not yet seen live: the limits say exactly what was seen and what was not.
- No Deferrals, the look at the first real case: it is recorded as an open promise with an owner, and it is no missing part of the change.

### Conclusion

A usage limit is a pause and no longer the end of the work.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds one repetition with a brake. A session gets one line for each limit in its log, and only when the reading says that the limit is over. If the provider refuses again at once, ten minutes pass before the next line, and the pause doubles up to five hours. It has no last try, because the work is still waiting; once the pause has grown to five hours, that is about five lines a day. A session that is ended or paused gets nothing more.

### Evidence pointers

tests/integration/agy-wall-wakes-stopped-session.test.ts.

### Seen before

- **Searched:** what happens today when a limit is over, and earlier changes to usage limits of Claude, Codex and Antigravity.
- **Found:** a message that was held back during a limit is delivered afterwards already. A session that was running when the limit came was left out.
- **Reused:** the same look once a minute and the same reading of the limit. New is only the question whether a running session stands still.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code on 2026-12-30 by a session that did not write it. On the newer release only an outdated comment was taken out; every other line of the change is the same.

Tier 1. Runtime files: src/core/SessionManager.ts, src/commands/server.ts, src/providers/adapters/antigravity-cli/observability/sessionId.ts, src/providers/adapters/antigravity-cli/transport/agySessionPlacement.ts. Test file: tests/integration/agy-wall-wakes-stopped-session.test.ts.

- **Harm removed.** A session that hits its usage limit in the middle of its work stops and waits. When the limit is over, nobody tells it. It stands still until somebody writes to it. Seen: one session stood still for hours after its limit had ended.
- **Smallest change.** The server looks once a minute anyway whether a limit is over. It now also looks at the running sessions, and types one line into those that this limit stopped. Whether a session stands still is read from its own log, so no new store and no setting is needed.
- **Left out on purpose.** Only Antigravity sessions that belong to a conversation are reached. A scheduled job has no such log on record and is not reached. Codex does nothing by itself after a limit either; a trial showed that, and it gets its own small change. A person gets no message about it.
- **In both cases.** A session is halfway through a long task when its usage limit is reached. The limit ends in the night. The session gets the line "The usage limit is over, please go on." and goes on. It gets that line once for this limit.
- **Over-block.** A session that is paused by its owner, has an open menu, or has worked since its limit gets nothing. If the pause cannot be read, it gets nothing either, and is looked at again a minute later.
- **Under-block.** If the log of a session cannot be read, it is not woken, and the server log says so. After a restart of the server the length of the pause between two lines is forgotten, so one line can come earlier than planned. A session that had finished its task and met the limit with a last small request gets the line too; that costs one short turn.
- **Layer and authority.** In the place that already acts when a limit is over. It uses the same reading of the limit, the same way to type a line for a session, and the same question whether the owner has paused the conversation. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** After a restart the server reads the whole log again. An old line that says "resets in 44 minutes" used to block the account anew, counted from the restart. The end is now counted from the time in that line, so an old limit no longer comes back.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: hardware-bound-resource. A running session and its log live on one computer, and the server of that computer wakes it.
- **External surfaces.** One line typed into a session of our own. It states a fact and asks to go on; it gives no new task and no permission, and the server notes it as its own line and not as the line of a person. Nothing goes to a person or to another agent.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-31, on the whole text without the numbers of the test runs: 8 findings. Four made the text more exact, none changed a line of the program.

- Framework-Agnostic, Codex stands still after a limit too: true. The two programs write different logs, so Codex gets its own small change behind this one. The text now says so.
- Verify the State, a finished session can look like a stopped one: true in one rare case. It then gets one line and answers with one short turn. The text now names it.
- Session Input Is a Principal, who speaks in the typed line: the line states a fact and asks to go on. It gives no task and no permission, and the server notes it as its own. The text now says so.
- Judgment Within Floors, where the five hours come from: the reason in the text was wrong, because longer limits exist. Five hours is what the program already assumes when a limit names no end. Corrected.
- Ownership-Gated Side Effects, a conversation that has moved to another computer: only a session that still runs on this computer can get the line. After a move the old one is closed, and until then its tools are refused.
- No Unbounded Loops, no last try: chosen on purpose. After a day of refusals the work still waits. The pause grows to five hours, and a session that is ended or paused gets nothing.
- Simplest Robust Route, not yet seen live: the limits say exactly what was seen and what was not.
- No Deferrals, the look at the first real case: it is recorded as an open promise with an owner, and it is no missing part of the change.

### Seen before

- **Searched:** what happens today when a limit is over, and earlier changes to usage limits of Claude, Codex and Antigravity.
- **Found:** a message that was held back during a limit is delivered afterwards already. A session that was running when the limit came was left out.
- **Reused:** the same look once a minute and the same reading of the limit. New is only the question whether a running session stands still.
