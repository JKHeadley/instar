# Side-Effects Review — Group: projects still going keep their session, Catch me up answers on every signed-in agent

**Version / slug:** `group-projects-keep-sessions-catch-me-up-answers`

**Change class:** correction — corrects: observed: on 27 December 2026 the session of a project that was still going was ended while it waited for a command of its own; on 27 December 2026 every tap on Catch me up said that the summary is unavailable, on an agent with app conversations only and on an agent whose Codex was installed but signed out; on 28 December 2026 a full test run was red by one case that has nothing to do with the change it tested, because the case read a log that was still being written — surface: the clean-up of idle sessions under pressure and the unread line of a conversation in the dashboard and one end-to-end test

1. **Harm, one per member:** (1) The session of a project that was still going was ended while it waited for its own command, and that command was lost with it. Seen once on 27 December 2026. (2) The button stood there and every tap failed. Seen on 27 December 2026 on a throwaway agent in two cases, with app conversations only and with a Codex that was installed but signed out. (3) A full test run was red by one case that has nothing to do with the change it tested, and the run had to be done again. Seen on 28 December 2026.
2. **Smallest change:** (1) One new reason to keep a session, read from the project list that exists; a session that waits for its own command is ended only while memory is critically short. LIVE: on with the installation. (2) The summary starts by itself, out of a builder that it did not need, and a signed-out Codex is passed over before the one call. LIVE: on with the installation. (3) The test waits until the flag and the complete line behind it stand in the log, and checks that same reading. LIVE: a test only.
3. **Left out:** (1) Sessions without a project are judged as before, and sessions named by hand as standing stay as they are. (2) A Claude or Gemini program that is installed but signed out still counts as signed in, because its sign-in cannot be read cheaply. (3) The way the stand-in program writes its log, and every time limit.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Waiting work is no longer ended because the processor is busy | group-projects-keep-sessions-catch-me-up-answers.md | upgrades/side-effects/projects-keep-sessions-catch-me-up-answers.eli16.md |
| The button is shown only where the server can answer a tap | group-projects-keep-sessions-catch-me-up-answers.md | upgrades/side-effects/projects-keep-sessions-catch-me-up-answers.eli16.md |
| The start of a job is checked on the finished line of the log | group-projects-keep-sessions-catch-me-up-answers.md | upgrades/side-effects/projects-keep-sessions-catch-me-up-answers.eli16.md |

The clean-up of sessions and the summary of unread messages both change `src/commands/server.ts`, in different places. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps the session of a project that is still going, one lets the summary of unread messages answer on every agent with a signed-in subscription, and one keeps a half-written log from failing a test run, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the clean-up a revert does. For the summary a revert does. For the test of the job start a revert does.

## Side-effects questions

1. **Over-block:** The idle session of a project that nobody closed stays and takes memory; a project session that looks stuck, or whose allowance is used up, stays as well until the project is paused or memory is critically short. For at most ten seconds after a sign-in the button can still be missing, and a page beside an older server shows none. The test of the job start still fails when the flag or its value never comes.
2. **Under-block:** When memory is critically short, an idle session of a project can still be ended; its conversation then goes on in a new session. With a Claude or Gemini program that is signed out, a tap can still end with the sentence that the summary is unavailable. A second flag written after the first complete line would be missed by the test of the job start, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The new reason only keeps sessions; it ends none. The summary only brings text to read, and a paid key is never used. The test of the job start changes no rights. See docs/signal-vs-authority.md.
5. **Interactions:** The clean-up of sessions and the summary of unread messages both change `src/commands/server.ts`, in different places. The record of ended sessions knows one new reason, `active-project`, and the wait after a refused end knows it too, so the clean-up does not try again every minute. The memory layers keep their own switch and limits. Asking whether Codex is signed in also runs the choice of its account, at most once in ten seconds. The test of the job start reads only the log of its own stand-in program.
6. **External surfaces:** The clean-up of idle sessions, one more reason in its record, and one line in the guide that agents read; The unread line of a conversation, one word in the list of conversations, and one line in the list of what the server can do; One automated test.
7. **Multi-machine posture:** Each machine looks at its own sessions and its own copy of the project list; a conversation that moved leaves no second session behind. The machine that serves the page says whether it can write a summary, and it writes it. The test of the job start runs the same on Linux and on a Mac.
8. **Rollback cost:** revert the commit, or one member's files. The older rule of the clean-up is back at the next start. The button is back on agents where every tap fails. The test of the job start can fail on a half-written log again.

## Framework generality

The clean-up asks the project list and is the same for every engine. The summary asks the engines in the order of the settings and takes the first one that is signed in. The test of the job start uses a stand-in program and calls no engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The clean-up of sessions, joined with main, on 27 and 28 December 2026: without the repair but with the new tests 154 of 167 cases of the five test files pass and exactly the thirteen planned ones fail. With it all 21227 cases of the 312 named files pass; 3 more are switched off in main itself.
- The summary of unread messages, joined with main, on 27 and 28 December 2026: without the repair but with the new tests 161 of 168 cases of the six test files pass and exactly the seven planned ones fail. With it all 21941 cases of the 377 named files pass; 4 more are switched off in main itself.
- The start of a job, joined with main, on Linux on 28 December 2026: with a stand-in that pauses for one second between the flag and its value the old wait fails exactly this one case. With the repair all seven cases of the file pass, none skipped.

## 6b. Operator-surface quality

No page changes with the clean-up. The unread line keeps its place; the button is missing where the server cannot answer. No page changes with the test of the job start.

## 6c. Delight the user

A button that is shown keeps its word.

The pictures come from a real browser with invented content.

One tap on Catch me up with five unread messages. Phone:

- Before: upgrades/side-effects/shots/catch-me-up-everywhere/before-tap-390.png
- After: upgrades/side-effects/shots/catch-me-up-everywhere/after-tap-390.png

The same tap. Computer:

- Before: upgrades/side-effects/shots/catch-me-up-everywhere/before-tap-1280.png
- After: upgrades/side-effects/shots/catch-me-up-everywhere/after-tap-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The clean-up starts nothing new; the reason to keep ends with the project. One tap is one call, and a failed call is not repeated. The test of the job start starts nothing that stays.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The clean-up existed; it did not ask whether a project was still going, nor whether memory or the processor was short. The button existed; the server could not answer it on every agent. The test existed; it waited for the flag alone.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the clean-up of sessions; one run for the summary of unread messages; one run for the test of the job start), every run completed; every point is answered in the member's record: One completed run on 27 December 2026 for the clean-up of sessions, three points, all answered in the record of the change, One completed run on 27 December 2026 for the summary of unread messages, eight points, all answered in the record of the change, One completed run on 28 December 2026 for the test of the job start, one remark about a second flag written later, named in the record and not changed.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/catch-me-up-everywhere/before-tap-390.png, upgrades/side-effects/shots/catch-me-up-everywhere/after-tap-390.png, upgrades/side-effects/shots/catch-me-up-everywhere/before-tap-1280.png, upgrades/side-effects/shots/catch-me-up-everywhere/after-tap-1280.png. Before, the line under the two buttons says that the summary is unavailable. After, two sentences stand there and the button says "Hide summary". The conversation and the summary are invented; no model wrote it. Nothing is cut off or overlaps between the count, the buttons and the summary, on the phone and on the computer. The pictures do not show the missing button.

## Member: A project that is still going keeps its session

- **Harm:** the session of a project that was still going was ended while it waited for its own command, and that command was lost with it. Seen once on 27 December 2026, in the record of ended sessions. The rule that allowed it did not ask whether the processor or the memory was short.
- **Smallest change:** the clean-up, its limits, its order and its record stay. New is one reason to keep a session, read from the project list that exists.
- **Left out on purpose:** sessions without a project are judged as before. Which sessions are named by hand as standing stays as it is.

### Summary of the change

activeProjectTopics.ts answers whether a conversation belongs to a project that is still going. ReapGuard and SessionManager keep such a session under a reason of its own. SessionReaper uses the memory level for work that waits, looks once more before the end, and lifts the new reason only while memory is critically short.

### Decision-point inventory

Whether a project is still going: every state except paused, completed, archived and abandoned. Whether a waiting session may be ended: only while memory is critically short. Whether the reason still holds: asked again right before the end.

### 1. Over-block

The idle session of a project that nobody closed stays and takes memory, as long as memory is not critically short. Two other ends are refused for such a session as well: the one for a session that looks stuck, and the one for a used-up allowance. If a really stuck session of a project stays, that is the place to look.

### 2. Under-block

When memory is critically short, an idle session of a project can still be ended. Its conversation then goes on in a new session, as before.

### 3. Level-of-abstraction fit

Simplest sound route: every end of a session goes through one place that asks one guard; the new reason stands there, so no other path has to know it.

### Framework generality

When a computer runs short, a helper ends sessions that sit idle, to give the others room. A project of several days often waits, and a session often waits for a command that it started itself.

### 4. Signal and authority

It only adds reasons to keep. It ends no session that was kept before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The record of ended sessions knows one new reason, “active-project”. The wait after a refused end knows it too, so the clean-up does not try again every minute. The installed guide is corrected in place, once, and only where its line stands as it was shipped.

### 6. External surfaces

The clean-up of idle sessions, one more reason in its record, and one line in the guide that agents read.

### 7. Multi-machine posture

Each machine looks at its own sessions and its own copy of the project list. A conversation that moved leaves no second session behind.

### 8. Rollback cost

Reverting the commit brings the older rule back at the next start. Nothing is stored that would have to be undone.

### Conclusion

Work that waits for a reason is left alone, and memory that is really short is still freed. The record of ended sessions names each end and each reason to keep. For two days after the installation no session of a project that is still going may stand there with a busy processor as the only cause.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The reason ends by itself when the project is paused, completed, archived or abandoned, or when the conversation moved.

### Evidence pointers

tests/unit/active-project-topics.test.ts, tests/unit/session-reaper.test.ts, tests/unit/session-manager-terminate.test.ts, tests/unit/standing-sessions-wiring.test.ts, tests/unit/PostUpdateMigrator-reaperBackgroundWorkBullet.test.ts. The record of ended sessions names each end and each reason to keep. For two days after the installation no session of a project that is still going may stand there with a busy processor as the only cause.

### Seen before

- **Waiting for its own command:** such a session is now ended only when memory is critically short. A busy processor alone no longer does it, because ending a command that waits gives back memory and no processor time.
- **One more look right before the end:** a command that started after the decision still keeps the session.
- **A project that is still going keeps its session.** The project list decides: as soon as a project is paused, completed, archived or abandoned, its session is an ordinary one again, also between the decision and the end.
- **No limit of days:** a project may wait long for an answer or a date, and that is no sign that it is over.
- **Waiting for the owner and halted count as still going,** because neither ends a project.
- **If the project list cannot be read,** the projects it named last keep their session, and nobody else gains one.
- **When memory is critically short,** the clean-up may still end the idle session of such a project. The rules about age, finished work and sign-in may not.
- **Sessions named by hand** are kept without that exception, as before.
- **A conversation that moved to another machine** is still closed on the old one, and a scheduled job belongs to no project.
- **What the owner has to do:** nothing. To let a project’s session go, pause the project or finish it.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named three points; each is answered here.

- **Judgment Within Floors.** The hold is not a judgment about the session but the state that the project itself carries, and everybody who may pause a project can take it away at once. A session that looks stuck and one with a used-up allowance were never ended by their own rules in the record since 20 November: the first was refused five times out of five by other reasons, the second did not occur. So this change takes nothing away that worked. If a really stuck session of a project stays, the record names the reason “active-project”, and a pause lets it go.
- **Verify the State, Not Its Symbol.** Right for a project that is added exactly while the list cannot be read. It then has no hold yet and is judged like every session today, with all other reasons to keep it. The other way round would be worse: with an unreadable list every session would have to stay. The list is read again after a minute and after every change that it reports.
- **Nothing that mattered is silently lost.** The end of a session that waits for its own command is written down with that fact, as work in progress. That makes the conversation eligible to be started again, and the new session sees in its record what was running. It happens only while memory is critically short, when the machine would otherwise end programs without asking anybody.

### Second-pass review

**Reviewer:** echo-small-failures-big-delays, not the author
**Verdict:** CODE PASS on 27 December 2026, read on aa9a250f654e6c2d80d4bb1435a7ad5798a78c37; the head 8a13af3933d4e4bef7d988b931afd58e949a8979 adds one line that names a type and changes nothing else; compared by the reviewer. On 28 December 2026 the change was laid on a newer base, head 50a9219142ebb30f41ec47af541933f7543d262c; every own line stayed the same, compared by a tool

- The reviewer read all eight source files and the five test files beside the older code and ran nothing.
- Found right: a pause wins, because the guard asks anew at the very end; the look for a command right before the end frees the mark again; a moved conversation and a planned restart lift both reasons to keep, the ordinary ends lift neither.
- Said for the record: two more ends are refused for the session of a project now, the one for a session that looks stuck and the one for a used-up allowance. In the record since 20 November the first was tried five times and refused five times by other reasons already, the second never ran.
- Laid on a newer release on 27 December 2026, head dc314ec32f67677666f4e61e54fbf78006faf860: the own lines are identical, compared by a tool, not read again.

Tier 1. Runtime file: src/core/activeProjectTopics.ts, src/core/ReapGuard.ts, src/core/SessionManager.ts, src/core/VetoedKillBackoff.ts, src/monitoring/SessionReaper.ts, src/commands/server.ts, src/scaffold/templates.ts, src/core/PostUpdateMigrator.ts. Test file: tests/unit/active-project-topics.test.ts, tests/unit/session-reaper.test.ts, tests/unit/session-manager-terminate.test.ts, tests/unit/standing-sessions-wiring.test.ts, tests/unit/PostUpdateMigrator-reaperBackgroundWorkBullet.test.ts.

- **Harm removed.** The session of a project that was still going was ended while it waited for its own command, and that command was lost with it. Seen once on 27 December 2026, in the record of ended sessions. The rule that allowed it did not ask whether the processor or the memory was short.
- **Smallest change.** The clean-up, its limits, its order and its record stay. New is one reason to keep a session, read from the project list that exists.
- **Left out on purpose.** Sessions without a project are judged as before. Which sessions are named by hand as standing stays as it is.
- **Over-block and under-block.** Over-block and under-block: which sessions stay.
- **Failure.** If the project list cannot be read or is incomplete, the projects named last are kept and nobody else is. If the conversation of a session is unknown, it gains nothing. The next look is a minute later.
- **Does the server wait?** Nobody waits. The project list is read again at most once a minute, and right after a project changed. No model is asked.
- **Layer and authority.** It only adds reasons to keep. It ends no session that was kept before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks at its own sessions and its own copy of the project list. A conversation that moved leaves no second session behind.
- **External surfaces.** The clean-up of idle sessions, one more reason in its record, and one line in the guide that agents read.
- **Rollback.** Reverting the commit brings the older rule back at the next start. Nothing is stored that would have to be undone.
- LIVE: on with the installation

### Seen before

- **Waiting for its own command:** such a session is now ended only when memory is critically short. A busy processor alone no longer does it, because ending a command that waits gives back memory and no processor time.
- **One more look right before the end:** a command that started after the decision still keeps the session.
- **A project that is still going keeps its session.** The project list decides: as soon as a project is paused, completed, archived or abandoned, its session is an ordinary one again, also between the decision and the end.
- **No limit of days:** a project may wait long for an answer or a date, and that is no sign that it is over.
- **Waiting for the owner and halted count as still going,** because neither ends a project.
- **If the project list cannot be read,** the projects it named last keep their session, and nobody else gains one.
- **When memory is critically short,** the clean-up may still end the idle session of such a project. The rules about age, finished work and sign-in may not.
- **Sessions named by hand** are kept without that exception, as before.
- **A conversation that moved to another machine** is still closed on the old one, and a scheduled job belongs to no project.
- **What the owner has to do:** nothing. To let a project’s session go, pause the project or finish it.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named three points; each is answered here.

- **Judgment Within Floors.** The hold is not a judgment about the session but the state that the project itself carries, and everybody who may pause a project can take it away at once. A session that looks stuck and one with a used-up allowance were never ended by their own rules in the record since 20 November: the first was refused five times out of five by other reasons, the second did not occur. So this change takes nothing away that worked. If a really stuck session of a project stays, the record names the reason “active-project”, and a pause lets it go.
- **Verify the State, Not Its Symbol.** Right for a project that is added exactly while the list cannot be read. It then has no hold yet and is judged like every session today, with all other reasons to keep it. The other way round would be worse: with an unreadable list every session would have to stay. The list is read again after a minute and after every change that it reports.
- **Nothing that mattered is silently lost.** The end of a session that waits for its own command is written down with that fact, as work in progress. That makes the conversation eligible to be started again, and the new session sees in its record what was running. It happens only while memory is critically short, when the machine would otherwise end programs without asking anybody.

### Framework generality

When a computer runs short, a helper ends sessions that sit idle, to give the others room. A project of several days often waits, and a session often waits for a command that it started itself.

## Member: Catch me up answers on every agent with a signed-in subscription

- **Harm:** the button stands there and every tap fails. Seen on 27 December 2026 on a throwaway agent in two cases: with app conversations only, without Telegram and Slack; and with Codex installed but signed out, although another subscription was signed in. Read in the code, not tried: the same on an ordinary agent that never switched the memory layers on.
- **Smallest change:** one small file that starts by itself, taken out of a builder it did not need. The rules of the summary are the ones from before, word for word. No new address and no new setting.
- **Left out on purpose:** a Claude or Gemini program that is installed but signed out is still taken for signed in, because its sign-in cannot be read cheaply. There the button is shown and a tap ends with the old sentence.

### Summary of the change

inboxCatchUp.ts holds the summary that stood in chunkBuilder.ts, with its own small daily limit and the same removal of secrets. server.ts builds it beside the shared model queue, outside the switch of the memory layers, and sends it through the interactive lane. IntelligenceRouter.ts picks the first engine that says it is signed in, in the order of the configuration and at last the agent’s own; CodexCliIntelligenceProvider.ts looks into its own sign-in file for that. The list answer carries catchUp when a tap can be answered.

### Decision-point inventory

Whether the button is shown, and which signed-in subscription writes the summary.

### 1. Over-block

For at most ten seconds after a sign-in the button can still be missing, because the answer about the sign-in is kept that long. A page beside an older server shows no button.

### 2. Under-block

A Claude or Gemini program that is installed but signed out counts as signed in, so there a tap can still end with “The summary is unavailable”.

### 3. Level-of-abstraction fit

Simplest sound route: at the server, which knows the sign-ins; the page only follows one word of it.

### Framework generality

The dashboard offers a short summary of the unread messages of one conversation. The button was there on agents that could not write one.

### 4. Signal and authority

None. The change blocks nothing and sends nothing to a person. It reads whether a sign-in is stored, never prints or copies it, and keeps the rule that a paid key is not used. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

A model writes the two or three sentences after a tap, as before. It decides nothing: the messages stand under it for comparison, and an answer that is empty, too long or UNKNOWN is not shown. The choice of the engine follows fixed rules.

### 5. Interactions

The memory layers keep their own switch and their own limits; their builder lost only the part that moved. The queue is the one that other answers for waiting people use, with its daily limit. Asking whether a Codex sign-in is there also runs the choice of the account, at most once in ten seconds, and that choice is remembered as the last one used. If it changes between a call and its failure, the one retry of another call can leave out the wrong account; that costs one retry.

### 6. External surfaces

The unread line of a conversation in the dashboard, the conversation list answer and the capability list.

### 6b. Operator-surface quality

The unread line has one task: get the owner up to date. “Catch me up” and “Jump to first new message” stand side by side as before. The first is shown only where the server can write a summary. No number of a record and no name of a setting is on the page. Agent proposes, operator approves: nothing is sent or changed by a tap, it only brings text to read.

### 6c. Delight the user

A button that keeps its word. The pictures come from a real browser on a throwaway agent with an invented conversation. The summary in the after pictures is an invented answer laid in by the browser.

1. Clear visual hierarchy: the count leads, the two buttons follow, the summary stands under them.
2. One obvious next action: tap once and read.
3. Calm spacing and type: no part of the page changes its place.
4. No internal ids or raw formatting: plain sentences only.
5. In a narrow window the buttons and the summary fit without a sideways scroll.

One tap on “Catch me up” in a chat with five unread messages, on an agent with app conversations only

- Before: upgrades/side-effects/shots/catch-me-up-everywhere/before-tap-1280.png

![Before: One tap on “Catch me up” in a chat with five unread messages, on an agent with app conversations only](shots/catch-me-up-everywhere/before-tap-1280.png)

- After: upgrades/side-effects/shots/catch-me-up-everywhere/after-tap-1280.png

![After: One tap on “Catch me up” in a chat with five unread messages, on an agent with app conversations only](shots/catch-me-up-everywhere/after-tap-1280.png)

The same tap in a narrow window

- Before: upgrades/side-effects/shots/catch-me-up-everywhere/before-tap-390.png

![Before: The same tap in a narrow window](shots/catch-me-up-everywhere/before-tap-390.png)

- After: upgrades/side-effects/shots/catch-me-up-everywhere/after-tap-390.png

![After: The same tap in a narrow window](shots/catch-me-up-everywhere/after-tap-390.png)

### 7. Multi-machine posture

Each machine answers for itself. The word in the list tells what the machine that serves the page can do, and that machine also writes the summary.

### 8. Rollback cost

Reverting the commit brings back the old behaviour. Nothing is stored on disk, so nothing has to be repaired.

### Conclusion

A button is shown only where it can keep its word, and it can keep it on many more agents. To be looked at after the installation: one tap on a throwaway agent without Telegram and without the setting must bring sentences, and the time from tap to text is measured. Before, one tap on a working agent took 17 seconds, of which the model needed 3.5; the aim is a middle under 6 seconds.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The button that could not answer is gone, and the summary no longer depends on Telegram, Slack or the memory layers.

### Evidence pointers

tests/e2e/context-layer-chunks-alive.test.ts, tests/integration/context-layer-chunks.test.ts, tests/integration/mobile-native-conversations.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/intelligence-router.test.ts, tests/unit/core/CodexCliIntelligenceProvider-account.test.ts. To be looked at after the installation: one tap on a throwaway agent without Telegram and without the setting must bring sentences, and the time from tap to text is measured. Before, one tap on a working agent took 17 seconds, of which the model needed 3.5; the aim is a middle under 6 seconds.

### Seen before

- **An agent with app conversations only** answers the tap with two or three sentences.
- **An ordinary agent** that never touched the setting of the memory layers answers too. Nothing else of the layers starts along with it.
- **A signed-out Codex** is passed over before the call, and the next signed-in subscription writes the summary.
- **The button is shown only where the server can answer.** The conversation list says so with one word, `catchUp`. A page that talks to an older server shows no button.
- **An owner who wrote the setting `contextBudget.enabled` as false** gets no button and no call.
- **As before:** never a paid key; one call for a tap, and a failed one is not repeated by itself; at most 50 messages and 12,000 characters, never cut silently; secrets are taken out of the text before and after.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named eight points; each is answered here.

- **Verify the State, Not Its Symbol.** Right for Claude and Gemini, and written down as a limit: an installed program that is signed out still counts there, because its sign-in cannot be read cheaply. For Codex, the case that was seen, the stored sign-in itself is now read before the call. The worst result of the limit is the old sentence after a tap.
- **Judgment Within Floors, the size.** The 50 messages and 12,000 characters are the bounds from before, unchanged. A longer interval is not cut: the page then offers the jump to the first new message, so nothing decisive is left out unseen.
- **Judgment Within Floors, the daily limit.** It is the limit from before, for one conversation, and it now belongs to the summary alone, so the memory layers can no longer use it up. The shared queue keeps its own limit for everything together.
- **Judgment Within Floors, one call.** One tap is one call; this was decided for the button when it was made and is kept. The repair lies before the call: an engine without a sign-in is passed over. A person who wants another try taps again.
- **Judgment Within Floors, the length of the answer.** The page asks for two or three sentences. An answer of more than 800 characters is not a short summary, and the messages themselves stand under it.
- **Boundaries Come From Governance, Not Self-Declaration.** That no paid key is used is the owner’s rule for this button, not one of this change.
- **Live-User-Channel Proof Before Done.** Right, and said plainly in the record: the repaired server has not written a summary with a real model yet. The real tap in a browser against the installed version is owed after the installation, and until then nobody tells an owner that it works on every agent.
- **An Instar Agent Always Serves a Team.** Who may read a conversation is decided where the list and the messages are served, and that is unchanged. The page sends the text that this reader already has, and the summary is kept apart for each reader.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 27 December 2026, read on d80fc037afc8f227d0ff4789f844cf12985837ce

- Read, not run. The program part was found good on the first head; one test had to change. Its last part would have read the sign-in of the computer that runs the test. It now uses only made-up sign-ins and covers the plain failure too.
- Found right: the check reads the same sign-in that the call uses; an engine on a key never counts, also as the last one; the cleaning before and after is the same; there is no repeat; the owner’s no gives no button and no call.
- Since the first pass exactly one comment line is new. It says what happens when the model call fails; that is true, the failed call is thrown again and nothing is answered in its place.
- Noted, without a hold: asking about the sign-in also runs the choice of the account, which is remembered. The record says what that can cost.
- **Pictures reviewed (echo-instar-dashboard-makeover):** before-tap-1280.png, before-tap-390.png, after-tap-1280.png, after-tap-390.png; opened by the reviewer, echo-instar-dashboard-makeover, not the author. The layout only: the pictures do not show when the button is hidden, nor a summary by a real model.

Tier 1. Runtime file: src/monitoring/contextLayers/inboxCatchUp.ts, src/monitoring/contextLayers/chunkBuilder.ts, src/core/IntelligenceRouter.ts, src/core/CodexCliIntelligenceProvider.ts, src/commands/server.ts, src/server/AgentServer.ts, src/server/routes.ts, src/server/mobileConversationRoutes.ts, src/server/CapabilityIndex.ts, dashboard/console/chats.js, docs/LLM-ROUTING-REGISTRY.md. Test file: tests/e2e/context-layer-chunks-alive.test.ts, tests/integration/context-layer-chunks.test.ts, tests/integration/mobile-native-conversations.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/intelligence-router.test.ts, tests/unit/core/CodexCliIntelligenceProvider-account.test.ts.

- **Harm removed.** The button stands there and every tap fails. Seen on 27 December 2026 on a throwaway agent in two cases: with app conversations only, without Telegram and Slack; and with Codex installed but signed out, although another subscription was signed in. Read in the code, not tried: the same on an ordinary agent that never switched the memory layers on.
- **Smallest change.** One small file that starts by itself, taken out of a builder it did not need. The rules of the summary are the ones from before, word for word. No new address and no new setting.
- **Left out on purpose.** A Claude or Gemini program that is installed but signed out is still taken for signed in, because its sign-in cannot be read cheaply. There the button is shown and a tap ends with the old sentence.
- **Over-block and under-block.** Over-block and under-block: when the button is shown.
- **Failure.** If no summary can be written, the old sentence stands there and “Jump to first new message” works. The failed call is not repeated by itself; the next tap tries again.
- **Does the server wait?** A person waits for the summary after a tap. It now goes into the lane for things a person waits for.
- **Layer and authority.** None. The change blocks nothing and sends nothing to a person. It reads whether a sign-in is stored, never prints or copies it, and keeps the rule that a paid key is not used. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine answers for itself. The word in the list tells what the machine that serves the page can do, and that machine also writes the summary.
- **External surfaces.** The unread line of a conversation in the dashboard, the conversation list answer and the capability list.
- **Rollback.** Reverting the commit brings back the old behaviour. Nothing is stored on disk, so nothing has to be repaired.
- LIVE: on with the installation

### Seen before

- **An agent with app conversations only** answers the tap with two or three sentences.
- **An ordinary agent** that never touched the setting of the memory layers answers too. Nothing else of the layers starts along with it.
- **A signed-out Codex** is passed over before the call, and the next signed-in subscription writes the summary.
- **The button is shown only where the server can answer.** The conversation list says so with one word, `catchUp`. A page that talks to an older server shows no button.
- **An owner who wrote the setting `contextBudget.enabled` as false** gets no button and no call.
- **As before:** never a paid key; one call for a tap, and a failed one is not repeated by itself; at most 50 messages and 12,000 characters, never cut silently; secrets are taken out of the text before and after.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named eight points; each is answered here.

- **Verify the State, Not Its Symbol.** Right for Claude and Gemini, and written down as a limit: an installed program that is signed out still counts there, because its sign-in cannot be read cheaply. For Codex, the case that was seen, the stored sign-in itself is now read before the call. The worst result of the limit is the old sentence after a tap.
- **Judgment Within Floors, the size.** The 50 messages and 12,000 characters are the bounds from before, unchanged. A longer interval is not cut: the page then offers the jump to the first new message, so nothing decisive is left out unseen.
- **Judgment Within Floors, the daily limit.** It is the limit from before, for one conversation, and it now belongs to the summary alone, so the memory layers can no longer use it up. The shared queue keeps its own limit for everything together.
- **Judgment Within Floors, one call.** One tap is one call; this was decided for the button when it was made and is kept. The repair lies before the call: an engine without a sign-in is passed over. A person who wants another try taps again.
- **Judgment Within Floors, the length of the answer.** The page asks for two or three sentences. An answer of more than 800 characters is not a short summary, and the messages themselves stand under it.
- **Boundaries Come From Governance, Not Self-Declaration.** That no paid key is used is the owner’s rule for this button, not one of this change.
- **Live-User-Channel Proof Before Done.** Right, and said plainly in the record: the repaired server has not written a summary with a real model yet. The real tap in a browser against the installed version is owed after the installation, and until then nobody tells an owner that it works on every agent.
- **An Instar Agent Always Serves a Team.** Who may read a conversation is decided where the list and the messages are served, and that is unchanged. The page sends the text that this reader already has, and the summary is kept apart for each reader.

### Framework generality

The dashboard offers a short summary of the unread messages of one conversation. The button was there on agents that could not write one.

## Member: A test waits for the value behind a flag, not for the flag alone

### Three questions

1. **Harm removed, and how often:** on 28 December 2026 a full test run was red by one case that has nothing to do with the change it tested. The run was lost and had to be done again.
2. **Smallest change:** the test waits until the flag and the complete line behind it stand in the log, and checks that same reading. Before, it waited for the flag alone. No time limit changed.
3. **Left out on purpose:** the way the stand-in program writes its log. A shell gives no promise that several lines arrive at once, so the reader has to wait for the whole.

### What is known and what is inferred

- Measured on a Mac with a reader that never pauses: in 44 of 300 starts the flag stood in the log without its value. The test itself looks every 200 milliseconds and meets this moment far less often.
- The search for the same pattern went through the tests whose stand-in writes its arguments into a log, and through the usual names of waits. A loop written by hand under another name would not be found.
- As before: a second flag that the stand-in writes after the first pair would be missed by the check for exactly one flag.

### What changes

- `tests/e2e/job-launch-lifecycle.test.ts`: the case that checks the effort level waits for the flag and a complete line behind it. The comment that called the log one single write was wrong and is gone.

### 1. Over-block

None. A wrong or an empty value still fails, as before.

### 2. Under-block

Another test that waits for a first word and then reads the rest of a log at once could still be red by chance.

### 3. Level-of-abstraction fit

In the one case that reads this log.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The other cases of the file do not read this log.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: the case fails only when the program is started with a wrong effort level. A longer limit is out: the wait ended too early, not too late. Failure prevented: a red run beside a change that has nothing to do with it. Guard: a trial in which the stand-in pauses for a second between the flag and its value.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the kept log of the red run, and the tests with such a stand-in
- **Found:** the log ends right behind the flag; no second test with this fault
- **Differs:** two other tests read a log of the same kind, one waits for the last word, one for both words.

### Constitution check

The check was run once on this text, on 28 December 2026 at 01:06, and it completed. One remark: the first complete pair of flag and value does not prove that the start line is written to its end, so a second flag written later would be missed by the check for exactly one flag. That is right, and it was so before: the old wait read even earlier. It is named below and not changed here, because no second flag was ever seen.

### Second-pass review

**Reviewer:** Ladder Operations (did not write it) read the whole difference: PASS. The wait asks for the flag and a complete line behind it, the checks use the same reading, no limit changed, and a wrong value still fails.
