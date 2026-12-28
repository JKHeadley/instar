# Side-Effects Review — Group: projects say what they wait for, and an agent keeps its recent work

**Version / slug:** `group-projects-say-it-agents-keep-it`

**Change class:** correction — corrects: observed: some projects had no status in Chats, the summary of the recent work was thrown away in conversations without an owner message, and one port test failed without a cause in the change — surface: project rows in Chats and Work, the recovery text after a shortening, and three port tests

1. **Harm, one per member:** (1) Some projects had no status in Chats. An open question hid it, and a project that was waiting could look as if work was moving. On a phone the status was missing on Work too. (2) In a conversation without a message of the owner the summary of the recent work was written and paid for at every update and then thrown away. After a shortening the agent was told that there was none. (3) One port test needed a second try in a full run beside a change that has nothing to do with it.
2. **Smallest change:** (1) The rows show the words that each project supplies, on a line of their own, and the link to the question stays. LIVE: on with the installation. (2) That part of the answer is kept as a note, with a line that says it comes from the work of the agent alone and says nothing about the purpose. No new model call. LIVE: on with the installation. (3) Three cases take their port from a test helper that existed already. No case less and no limit changed. LIVE: tests only, no program code.
3. **Left out:** (1) An older server can still give a warning without the full explanation. (2) A purpose from older messages that were never processed, and when a conversation is shortened. (3) The program itself, which looks for a free port correctly, and two other tests with a similar pattern.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| In Chats and Work you can see what each project is waiting for, also when it has a question for you | group-projects-say-it-agents-keep-it.md | upgrades/side-effects/projects-say-it-agents-keep-it.eli16.md |
| In a conversation you have not written in, the agent remembers after a shortening what it was working on | group-projects-say-it-agents-keep-it.md | upgrades/side-effects/projects-say-it-agents-keep-it.eli16.md |
| Three port tests take a port from a range that the system does not hand out | group-projects-say-it-agents-keep-it.md | upgrades/side-effects/projects-say-it-agents-keep-it.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one shows the status of a project beside its question, one keeps the summary of the recent work, and one makes three port tests independent of other programs, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the project status a revert does. For the recent-work note a revert does. For the port tests a revert does.

## Side-effects questions

1. **Over-block:** A project that reports it is finished has a neutral label until somebody confirms it. A note with an unreadable time is not kept; the next update brings one. The lower range is outside the range of the system by default only.
2. **Under-block:** Without a readable status the row says Unknown. When a conversation moves to another machine, the note is missing until the first update there. A very short moment stays between choosing a port and opening it.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only projects that the person can already read are shown. Text of the agent still cannot start a purpose or a decision. The port tests touch no permission. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The words come from the project list that the page reads already. The first message of the owner removes the note. Other tests use the same helper already.
6. **External surfaces:** The project rows in Chats and Work; The text that an agent reads after a shortening; None for the port tests.
7. **Multi-machine posture:** The browser shows the words of the answer it got; two machines can have readings of different age. The note stays on the machine that wrote it, so that it cannot cover a summary made from the words of the owner elsewhere. The port tests run on every test machine.
8. **Rollback cost:** revert the commit, or one member's files. The rows show the old labels again. Notes that are left are ignored by the older code. The port tests ask the system for a port again.

## Framework generality

The page is the same for every engine. Claude Code and Codex write the same record, and the last sentences are read from the session files of both. The port tests do not depend on an engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The project status, on 28 December 2026: quiet, unconfirmed and unknown projects, a project with a question, and one with a single chat. The phone layout still shows eight full rows.
- The recent-work note, on 28 December 2026: copies of real conversations of both engines with a real model, a refused purpose, a later and an earlier note, and the first message of the owner that removes it.
- The port tests, on 28 December 2026: the whole file ten times in a row, none failed and none was skipped.

## 6b. Operator-surface quality

The rows of projects in Chats and Work get a line for the status. No page changes for the recent-work note. No page changes for the port tests.

## 6c. Delight the user

A project says what it waits for, and an agent goes on where it was.

The pictures come from a real browser with invented content.

A project with a question, in Chats. Phone:

- Before: upgrades/side-effects/shots/project-status-in-chats/before-question-390.png
- After: upgrades/side-effects/shots/project-status-in-chats/after-question-390.png

The same. Computer:

- Before: upgrades/side-effects/shots/project-status-in-chats/before-question-1280.png
- After: upgrades/side-effects/shots/project-status-in-chats/after-question-1280.png

The project list on Work. Phone:

- Before: upgrades/side-effects/shots/project-status-in-chats/before-work-390.png
- After: upgrades/side-effects/shots/project-status-in-chats/after-work-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No timer and no request is added for the project status. The note is written at updates that happen anyway. The port tests add no repeat.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The words were in the project list, but the page dropped them when a question arrived. The rule that agent text starts no purpose stays; it also threw away the harmless part of the same answer. The helper existed; these three cases did not use it.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the project status; one run for the recent-work note; one run for the port tests), every run completed; every point is answered in the member's record: One completed run for the project status, three points, all answered in the record of the change, One completed run for the recent-work note, two points, both answered in the record of the change, One completed run for the port tests, two points, both led to repairs of the text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/project-status-in-chats/before-question-390.png, upgrades/side-effects/shots/project-status-in-chats/after-question-390.png, upgrades/side-effects/shots/project-status-in-chats/before-question-1280.png, upgrades/side-effects/shots/project-status-in-chats/after-question-1280.png, upgrades/side-effects/shots/project-status-in-chats/before-work-390.png, upgrades/side-effects/shots/project-status-in-chats/after-work-390.png. 

## Member: Show project status beside questions and single chats

- **Harm:** Some projects had no status in Chats. An open question hid the label, and a project waiting for the team could still say Moving. The phone layout also hid the status on Work.
- **Smallest change:** Show the words supplied with each project. Keep the question link visible and give the status its own line. When no status is available, show Unknown in grey.
- **Left out on purpose:** Earlier servers can still supply a warning without the full explanation. A reported completion awaiting confirmation now has a neutral label on Work and Chats and no warning on the folded section.

### Summary of the change

Some projects had no status in Chats. An open question hid the label, and a project waiting for the team could still say Moving. The phone layout also hid the status on Work. Show the words supplied with each project. Keep the question link visible and give the status its own line. When no status is available, show Unknown in grey.

### Decision-point inventory

Show the words supplied with each project. Keep the question link visible and give the status its own line. When no status is available, show Unknown in grey. The current project read supplies the words. Displaying them requires no new request.

### 1. Over-block

Earlier servers can still supply a warning without the full explanation. A reported completion awaiting confirmation now has a neutral label on Work and Chats and no warning on the folded section.

### 2. Under-block

If a project has no readable status and no explicit warning, its label stays neutral.

### 3. Level-of-abstraction fit

Simplest sound route: The project model supplies the status and its colour.

### Framework generality

The same list supplies the words for every engine.

### 4. Signal and authority

Only the project data already readable by the person is shown. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An owner question keeps its own link. Long status lines can wrap.

### 6. External surfaces

The project rows in Chats and Work use one source for their status.

### 6b. Operator-surface quality

The folded Projects heading and its warning are both readable at 320 pixels. View question stays below Waiting on us until Friday and points to the conversation with the question. Each of the five sample Work rows has a separate status line and a 44-pixel target at 320 and 390 pixels.

### 6c. Delight the user

An unconfirmed report of completion now uses a neutral colour in Chats and Work. It no longer supplies a warning on the folded Projects heading. A project can be waiting on the team and still have an open question for the person reading the list.

Before: upgrades/side-effects/shots/project-status-in-chats/before-warning-320.png

After: upgrades/side-effects/shots/project-status-in-chats/after-warning-320.png

Before: upgrades/side-effects/shots/project-status-in-chats/before-question-320.png

After: upgrades/side-effects/shots/project-status-in-chats/after-question-320.png

Before: upgrades/side-effects/shots/project-status-in-chats/before-work-320.png

After: upgrades/side-effects/shots/project-status-in-chats/after-work-320.png

Before: upgrades/side-effects/shots/project-status-in-chats/before-question-390.png

After: upgrades/side-effects/shots/project-status-in-chats/after-question-390.png

Before: upgrades/side-effects/shots/project-status-in-chats/before-work-390.png

After: upgrades/side-effects/shots/project-status-in-chats/after-work-390.png

Before: upgrades/side-effects/shots/project-status-in-chats/before-question-1280.png

After: upgrades/side-effects/shots/project-status-in-chats/after-question-1280.png

### 7. Multi-machine posture

The current project read supplies the words. Displaying them requires no new request.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

No project state or question is changed. The model cases cover quiet, unconfirmed and unknown projects. The page cases check a project with a question and a project with only one chat. The phone layout test still requires eight full rows and a minimum tap height of 44 pixels.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Recompute the displayed words whenever the project list refreshes.

### Evidence pointers

tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-project-rows.test.ts. The model cases cover quiet, unconfirmed and unknown projects. The page cases check a project with a question and a project with only one chat. The phone layout test still requires eight full rows and a minimum tap height of 44 pixels.

### Seen before

- **Searched:** Chat groups, single conversations and Work rows.
- **Found:** The group renderer discarded a status when a question arrived.
- **Reused:** The words already supplied by the project list.

### Constitution check

The review checked 113 standards and raised three questions.

**113. Across machines.** Each browser displays the words from the project response it receives. Two machines can have different snapshots. An older response can supply a warning without a full explanation. When neither is available the row says Unknown. This change writes no shared state.

**123. Team access.** The status comes from an existing project row. The question link still requires a matching question supplied to this signed-in browser by the existing request list. A project status alone cannot create that link. Opening it uses the same chat route and permission checks.

**62. Live proof.** The review and pictures cover the code and a browser fixture. After installation, check the actual list at phone and desktop widths against the server's words and follow a visible question to its chat without answering it. That check remains open.

### Second-pass review

**Reviewer:** No Security Stalls.

**Verdict:** PASS on the code. Another session reviewed the code on 28 December 2026. The builder checked the browser with invented data in the dark theme at default text size.

The folded Projects heading and its warning are both readable at 320 pixels. View question stays below Waiting on us until Friday and points to the conversation with the question. Each of the five sample Work rows has a separate status line and a 44-pixel target at 320 and 390 pixels.

An unconfirmed report of completion now uses a neutral colour in Chats and Work. It no longer supplies a warning on the folded Projects heading. A project can be waiting on the team and still have an open question for the person reading the list.

The builder compared the open question at 1280 pixels in before-question-1280.png and after-question-1280.png.

The builder compared the open question at 320 pixels in before-question-320.png and after-question-320.png.

The builder compared the open question at 390 pixels in before-question-390.png and after-question-390.png.

The builder compared the folded warning at 320 pixels in before-warning-320.png and after-warning-320.png.

The builder compared the Work list at 320 pixels in before-work-320.png and after-work-320.png.

The builder compared the Work list at 390 pixels in before-work-390.png and after-work-390.png.

Tier 1. Runtime file: dashboard/console/chats-model.js, dashboard/console/chats.js, dashboard/console/projects-model.js, dashboard/console/needs-model.js, dashboard/console/console.css. Test file: tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-project-rows.test.ts.

- **Harm removed.** Some projects had no status in Chats. An open question hid the label, and a project waiting for the team could still say Moving. The phone layout also hid the status on Work.
- **Smallest change.** Show the words supplied with each project. Keep the question link visible and give the status its own line. When no status is available, show Unknown in grey.
- **Left out on purpose.** Earlier servers can still supply a warning without the full explanation. A reported completion awaiting confirmation now has a neutral label on Work and Chats and no warning on the folded section.
- **Over-block and under-block.** Earlier servers can still supply a warning without the full explanation. A reported completion awaiting confirmation now has a neutral label on Work and Chats and no warning on the folded section.
- **Failure.** If a project has no readable status and no explicit warning, its label stays neutral.
- **Does the server wait?** No additional network request or timer.
- **Layer and authority.** Only the project data already readable by the person is shown. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The current project read supplies the words. Displaying them requires no new request.
- **External surfaces.** The project rows in Chats and Work use one source for their status.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: After installation compare visible project labels to the project list on phone and desktop. Check a quiet project and a question link.

### Seen before

- **Searched:** Chat groups, single conversations and Work rows.
- **Found:** The group renderer discarded a status when a question arrived.
- **Reused:** The words already supplied by the project list.

### Constitution check

The review checked 113 standards and raised three questions.

**113. Across machines.** Each browser displays the words from the project response it receives. Two machines can have different snapshots. An older response can supply a warning without a full explanation. When neither is available the row says Unknown. This change writes no shared state.

**123. Team access.** The status comes from an existing project row. The question link still requires a matching question supplied to this signed-in browser by the existing request list. A project status alone cannot create that link. Opening it uses the same chat route and permission checks.

**62. Live proof.** The review and pictures cover the code and a browser fixture. After installation, check the actual list at phone and desktop widths against the server's words and follow a visible question to its chat without answering it. That check remains open.

### Framework generality

The same list supplies the words for every engine.

## Member: A conversation without an owner message keeps its summary of the recent work

- **Harm:** in a conversation in which no message of the owner had been processed, the summary of the recent work was written and paid for at every update and then thrown away. After a shortening the agent was told that no summary existed.
- **Smallest change:** the part of the answer that describes the work is kept as a note and shown as the summary of the recent work, with a line that says what it is. No new model call. Everything that touches the purpose stays refused, as before.
- **Left out on purpose:** a real purpose from older messages of the owner that were never processed, and any change to when a conversation is shortened. Both are separate steps.

### Summary of the change

Tier 1. TopicIntentStore.updateAwareness keeps currentWork of a refused agent update as workNote (nextWorkNote decides by turn, then time) and removes it with the first awareness (withNewerWorkNote). projectWorkNote writes it as H1 with basis "work-only" and the disclosure line; H2 is not written. buildExtractorPrompt shows the note only to an awareness-only update, which creates no refs. reproject compares by the same order. LayerStore does not replicate such a record, and newestWork leaves it out.

### Decision-point inventory

None. Whether a note is kept follows from who spoke, whether a purpose exists, and the order of time.

### 1. Over-block

Nothing new is refused.

### 2. Under-block

A summary can be wrong about the work, as any summary can. It carries its date and its origin, and the owner's words stand above it.

### 3. Level-of-abstraction fit

Simplest sound route: the store that refuses the answer is the only place that knows both that it was refused and what it said.

### Framework generality

claude-code and codex-cli alike: both write the same topic record, and the agent's own last sentences are read from the session files of both.

### 4. Signal and authority

No permission changes. Agent text still cannot start a purpose, a phase, a ledger entry or a decision. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The rule that agent text starts no purpose, no phase and no ledger entry is unchanged. The summary stays on the machine and with the audience of the conversation it belongs to, as before.

### 6. External surfaces

The text that an agent reads after a shortening. No route and no page of the dashboard changes; the project page leaves these notes out.

### 7. Multi-machine posture

The note and the summary made from it stay on the machine that wrote them. The reason: of two copies the newest wins, so a note from a machine without the purpose would cover the summary that came from the owner's words on another one. When a conversation moves, the first update there writes a new note from the session's own work.

### 8. Rollback cost

Revert the commit. Notes left in topic files are ignored by the older code. The same revert marks the summaries made from them as missing.

### Conclusion

The agent knows after a shortening what it was doing, also where the owner has not spoken, and the purpose stays the owner's alone. Tried on copies of real conversations of both kinds of session with a real model: each got its summary, no message of the owner left the short text, and the packet stayed verified. The trial showed that summaries made from tool results alone described the sample and not the work; that is repaired here.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no loop, no schedule and no model call. There is one note per conversation; a later one replaces it.

### Evidence pointers

tests/integration/context-layer-topic-intent.test.ts, tests/unit/TopicAwareness.test.ts, tests/unit/TopicIntent-extractor.test.ts, tests/unit/context-layer-cadence.test.ts, tests/unit/context-layer-standing-packet.test.ts, tests/e2e/project-roster-inventory-alive.test.ts. Tried on copies of real conversations of both kinds of session with a real model: each got its summary, no message of the owner left the short text, and the packet stayed verified. The trial showed that summaries made from tool results alone described the sample and not the work; that is repaired here.

### Seen before

- **Searched:** the writers and readers of the topic record and of the recent-work layer, and open and merged pull requests on topic awareness.
- **Found:** the rule that agent text must not start a purpose is right; it also threw away the harmless part of the same answer.
- **Differs:** a separate, labelled note, in place of a provisional purpose that every reader would have to tell from a real one.

### Constitution check

One completed run, 113 standards, two possible points, both answered here.

- **Why does the note stay on one machine?** Shared copies follow one rule: the newest wins. A machine that has no purpose for a conversation would write a note, and that note would cover the summary that came from the owner's words on another machine. Then the agent would know less, not more. When a conversation moves, the first update on the new machine writes a note from the session's own work, so the gap lasts until then. The reason now stands in the text above.
- **Why only one note, and why does the newest win?** It answers one question: what is being done right now. A summary with a purpose is replaced in the same way today. Unfinished work does not depend on it: promises, the detailed records of finished stretches and the long view are kept in their own places. The previous note is given to the next periodic update, so work that goes on can stay in the text.

### Second-pass review

**Reviewer:** Claude Builder Two, independent of the author.

**Verdict:** PASS on the code, on f00a5983 (red 279f027d). The first head already passed; two small points were taken, each one line: a stored note is taken over only when there was no purpose before, and the line in the prompt fits an agent message as well as a periodic update.

Before that, the design was reviewed three times by Opus 5.6 and twice by a GPT model. What they found was taken, among it: the note never reaches the prompt of an owner message, neither directly nor by way of a reference; notes are repaired in the same order in which they replace each other; and the store itself says whether it kept a note.

Tier 1. Runtime file: src/core/TopicIntent.ts, src/core/TopicAwareness.ts, src/core/TopicIntentExtractor.ts, src/core/TopicIntentCapture.ts, src/monitoring/contextLayers/layerCaptureWiring.ts, src/monitoring/contextLayers/layerProjection.ts, src/monitoring/contextLayers/layerCadence.ts, src/monitoring/contextLayers/layerTicker.ts, src/monitoring/contextLayers/layerSpendLog.ts, src/monitoring/contextLayers/LayerStore.ts, src/monitoring/contextLayers/standingPacket.ts, src/server/workProjectsRoutes.ts. Test file: tests/integration/context-layer-topic-intent.test.ts, tests/unit/TopicAwareness.test.ts, tests/unit/TopicIntent-extractor.test.ts, tests/unit/context-layer-cadence.test.ts, tests/unit/context-layer-standing-packet.test.ts, tests/e2e/project-roster-inventory-alive.test.ts.

- **Harm removed.** In a conversation in which no message of the owner had been processed, the summary of the recent work was written and paid for at every update and then thrown away. After a shortening the agent was told that no summary existed.
- **Smallest change.** The part of the answer that describes the work is kept as a note and shown as the summary of the recent work, with a line that says what it is. No new model call. Everything that touches the purpose stays refused, as before.
- **Left out on purpose.** A real purpose from older messages of the owner that were never processed, and any change to when a conversation is shortened. Both are separate steps.
- **Over-block and under-block.** A summary with an unreadable time is not kept. The next update brings one.
- **Failure.** If the note cannot be written, the conversation is as before: the summary is said to be missing. A lost write is repaired at the next look.
- **Does the server wait?** No. The same answer of the model is used that was written before.
- **Layer and authority.** No permission changes. Agent text still cannot start a purpose, a phase, a ledger entry or a decision. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The note and the summary made from it stay on the machine that wrote them. The reason: of two copies the newest wins, so a note from a machine without the purpose would cover the summary that came from the owner's words on another one. When a conversation moves, the first update there writes a new note from the session's own work.
- **External surfaces.** The text that an agent reads after a shortening. No route and no page of the dashboard changes; the project page leaves these notes out.
- **Rollback.** Revert the commit. Notes left in topic files are ignored by the older code. The same revert marks the summaries made from them as missing.
- LIVE: on with the installation; a conversation has it from its next update on

### Seen before

- **Searched:** the writers and readers of the topic record and of the recent-work layer, and open and merged pull requests on topic awareness.
- **Found:** the rule that agent text must not start a purpose is right; it also threw away the harmless part of the same answer.
- **Differs:** a separate, labelled note, in place of a provisional purpose that every reader would have to tell from a real one.

### Constitution check

One completed run, 113 standards, two possible points, both answered here.

- **Why does the note stay on one machine?** Shared copies follow one rule: the newest wins. A machine that has no purpose for a conversation would write a note, and that note would cover the summary that came from the owner's words on another machine. Then the agent would know less, not more. When a conversation moves, the first update on the new machine writes a note from the session's own work, so the gap lasts until then. The reason now stands in the text above.
- **Why only one note, and why does the newest win?** It answers one question: what is being done right now. A summary with a purpose is replaced in the same way today. Unfinished work does not depend on it: promises, the detailed records of finished stretches and the long view are kept in their own places. The previous note is given to the next periodic update, so work that goes on can stay in the text.

### Framework generality

claude-code and codex-cli alike: both write the same topic record, and the agent's own last sentences are read from the session files of both.

## Member: The port tests take ports from outside the usual range of the system

### Three questions

1. **Harm removed, and how often:** on 28 December 2026 one case needed a second try in a full test run beside a change that has nothing to do with it. It found no free port, where it had just released one.
2. **Smallest change:** three cases take their port from the existing helper `tests/helpers/freePort.ts`, whose ports lie below the range macOS and Linux give to every program by default. No case less, no check weaker, no time limit changed.
3. **Left out on purpose:** the program itself, which looks for a free port correctly. Also two other tests with a similar pattern, of which no failure was seen.

### What is known and what is inferred

- A trial of 28 December 2026 released about ten thousand ports from each range while other programs opened connections: some of the range of the system belonged to somebody else a tenth of a second later, none of those between 26000 and 31999. The trial itself had used up nearly the whole range of the system, far more than a test run does. It shows that this happens, not how often.
- Not ruled out for the case of that day: the lookup has a limit of five seconds, and the record of the run keeps no duration. If the failure comes back after this change, that limit is the cause to look at.

### What changes

- `tests/unit/agent-registry.test.ts`: three cases ask the helper for a port, where they let the system choose one before, released it and expected it to be free still.

### 1. Over-block

None. A taken port must still be refused, and the cases that check this are unchanged in what they expect.

### 2. Under-block

A program that opens exactly the chosen port between two steps of a case would still disturb it. Below that range this happens only to programs that ask for that very number. Two of the three cases first open a listener on the port and release it later: before, the system chose the port and opened it in one step; now there is a very short moment between the choice and the opening. A computer whose range was set lower by hand would lose the advantage, and the cases would be as before.

### 3. Level-of-abstraction fit

In the three cases that release a port and use it again.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The helper is used by other tests already and never gives the same port twice within one test file.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: the cases fail only when the program treats a port wrongly. A longer wait or a second try is out: both hide the cause. Failure prevented: a second try beside a change that has nothing to do with it. Guard: the helper, which stays below the range macOS and Linux use by default.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** all cases of this test file that release a port, the helper for free ports, and other tests that release a port and use its number
- **Found:** the helper was there; three cases did not use it
- **Differs:** the two other tests want a port on which nothing answers, or start one program on it at once.

### Constitution check

One run on 28 December 2026 checked an earlier version of this text against every rule, with two notes, and both led to repairs of the text. It now says that two of the three cases have a new, very short moment between choosing a port and opening it, and that the lower range is outside the range of the system by default only.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code read before the seal: PASS on 28 December 2026. No case less, no expectation changed; the cases that hold their port to the end rightly keep the port the system chooses. Its remark is kept in this text: the change removes the race for the port, it does not prove that this race was the cause of the failure of that day.
