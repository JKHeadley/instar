# Side-Effects Review — Group: fewer false findings, new messages are counted in sight, and four test files wait less

**Version / slug:** `group-fewer-false-findings-and-whats-new`

**Change class:** capability — ladder: not applicable: two members only take something away, one shows a line and a button that the person taps, one shortens waits in tests, and nothing acts by itself

1. **Harm, one per member:** (1) The built-in claim reviewer flagged accurate statements too often in testing. (2) A small check reads each message that the agent sends. When a sentence looks like “I cannot do this”, it reminds the agent to try first, and it also puts the message on the list of blockers. Of 50 entries that were read on 27 December 2026, 47 were ordinary messages, and the few real blockers were lost among them. (3) The list shows how many messages are new, but opening the conversation makes that number go away at once. Then nothing tells where the new part begins. (4) Every change waits for one complete test run. Four test files in it sit still for about ninety seconds together (calculated from the code): they wait for a pause of the program that none of their checks is about.
2. **Smallest change:** (1) One reviewer is removed from the list, together with its file, and the guide, the lists of components and the review tests follow. LIVE: on with the installation. (2) The check keeps its reminder, word for word, and stops writing to the list. One line at its end shows a ready command that records a real blocker on purpose. LIVE: on with the installation. (3) An opened conversation keeps the number that stood in the list and shows it above the messages, with a button that jumps to the first new one. LIVE: on with the installation. (4) The stall test uses an option that exists, the two notice tests read their settings four times a second through one new option that only the test sets, and two waits for a lock end at once. LIVE: on with the next test run.
3. **Left out:** (1) The check of completion reports, the checks of outgoing messages, the shared context and all other reviewers. (2) The entries that are already on the list, recording a blocker by hand, the proof before one is settled and the checks of outgoing messages. (3) When a conversation counts as read, how it is counted and what is stored. No summary is written and no model is asked. (4) The tests whose waiting is the proof, among them the first real retry of a held message.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The reviewer that flagged correct claims | group-fewer-false-findings-and-whats-new.md | upgrades/side-effects/fewer-false-findings-and-whats-new.eli16.md |
| A word match files no blocker | group-fewer-false-findings-and-whats-new.md | upgrades/side-effects/fewer-false-findings-and-whats-new.eli16.md |
| An opened conversation keeps the number of new messages and leads to the first | group-fewer-false-findings-and-whats-new.md | upgrades/side-effects/fewer-false-findings-and-whats-new.eli16.md |
| Four test files wait less | group-fewer-false-findings-and-whats-new.md | upgrades/side-effects/fewer-false-findings-and-whats-new.eli16.md |

S1832 and S1714 both change src/core/PostUpdateMigrator.ts and src/scaffold/templates.ts: one a paragraph about the reviewers and its update step, the other the hook with the word check and two sentences about blockers. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one retires a reviewer that doubted correct statements, one stops ordinary messages from landing on the list of blockers, one shows in an opened conversation how much is new since the last visit, and one lets four test files stop waiting for pauses that they do not check, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the reviewer a revert does. For the word match a revert does. For the number a revert does. For the shorter waits a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** The retired reviewer no longer flags an error that it might have caught. A real blocker that the agent does not record is not on the list; before, it stood there among so many ordinary messages that nobody found it. When the place where one stopped reading is not known, or the list comes only after the conversation was marked as read, no line is shown. After an empty first answer the button can stay grey until the conversation is opened again. With the longer wait a notice case sometimes also met the five-second maintenance pass of the sender; no case ever asked for that.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The reviewers and the rules for sending keep their rights; one reviewer is gone. The hook only shows a text; it no longer writes. A number and a jump give no right. An option for a pause gives no right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; S1832 and S1714 change different parts of the updater and of the guide. The other reviewers still see the results of the tools; the guide paragraph is replaced only where it stands exactly as it was shipped. The ready command uses the route that exists for recording a blocker, and the words of the message travel as data. The jump uses the same loading of earlier messages as the button "Earlier messages"; one tap loads at most five earlier pages and then stops. The sender of Telegram messages still reads its settings every five seconds, because nothing outside the tests sets the option.
6. **External surfaces:** The guide of the agent and the public list of reviewers change; The list of blockers gets fewer wrong entries, and the reminder that the agent sees has one more line; An opened conversation has one more line and one more button above its messages; The sender of Telegram messages has one more option in the code that no setting reaches.
7. **Multi-machine posture:** Each machine stops loading the reviewer with its own update; stored settings stay readable. The ready command writes to the server on the same machine, as the hook did. The number and the place come with the list, also for a conversation on another machine. The option is unset on every machine and holds no state.
8. **Rollback cost:** revert the commit, or one member's part of it. The reviewer comes back with the version before; settings and history stay. The automatic entries come back at the next update; nothing stored changes. The line and the button go; nothing stored has changed. The tests wait longer again; nothing is stored.

## Framework generality

The list of reviewers is the same for every framework. The hook is the same file for Claude Code and for Codex. The Chats page speaks with the server, not with a framework. The tests and the option do not depend on a framework.

## Self-action

unbounded-self-action: no job is added and nothing starts by itself; the only new timer ends the highlight of a message after a tap.

## Tests

- The retired reviewer: without the change but with the new tests, joined with main, 34 of 36 cases of the two test files pass and exactly the two planned ones fail. With it, on 27 December 2026, taken over three runs, all 770 cases of the 64 named files pass (449 unit, 140 integration, 181 end to end), 1 more is switched off in main itself.
- The word match: without the change but with the new tests, joined with main, on 27 December 2026, 43 of 48 cases of the two test files pass and exactly the five planned ones fail. With it, joined with main, all 18,197 cases of the 224 named files pass (17,510 unit, 236 integration, 451 end to end), none skipped.
- New since your last visit: without the change but with the new tests, joined with main, on the Mac mini on 27 December 2026: 85 of 89 cases of the test file pass and exactly the four planned ones fail. With it: all 839 cases of the 30 named files pass (796 unit, 33 integration, 10 end to end), none skipped.
- The shorter waits, joined with main on 27 December 2026: 624 of 624 cases of 53 files pass on a machine of GitHub and 117 of 117 cases of 4 files on a Mac, none skipped. With the program damaged on purpose exactly the six planned cases fail; one more planned damage turns no case red, before this change and after it.

## 6b. Operator-surface quality

No screen shows the reviewer. The list of blockers keeps its look. The number stands above the messages, then the button, then the messages. The shorter waits have no screen.

## 6c. Delight the user

The agent is stopped less often by a wrong finding, the list of blockers shows real ones, and nobody has to guess where they stopped reading.

The pictures come from a real browser with invented content.

An opened conversation. Phone:

Before: upgrades/side-effects/shots/new-since-your-last-visit/before-390.png
After: upgrades/side-effects/shots/new-since-your-last-visit/after-count-390.png

Only a smallest number is known: upgrades/side-effects/shots/new-since-your-last-visit/after-atleast-390.png. The jump is searching further back: upgrades/side-effects/shots/new-since-your-last-visit/after-searching-390.png.

An opened conversation. Computer:

Before: upgrades/side-effects/shots/new-since-your-last-visit/before-1280.png
After: upgrades/side-effects/shots/new-since-your-last-visit/after-count-1280.png

Only a smallest number is known: upgrades/side-effects/shots/new-since-your-last-visit/after-atleast-1280.png. The jump is searching further back: upgrades/side-effects/shots/new-since-your-last-visit/after-searching-1280.png.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop or retry is added; one tap on the jump loads at most five earlier pages, and the found message is lit up for a moment. The retired reviewer starts nothing any more. The hook makes one call to the server less. One tap on the jump loads at most five earlier pages and then stops. The pause between two reads of the settings stays five seconds outside the tests.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The checks of completion reports and of outgoing messages have their own callers. The hook was the only place that opened a blocker from a word match. The list already had the number and the place; the page dropped both when it opened. The stall helper and the browser script had such an option already; the sender gets one of the same kind.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the reviewer; one run for the word match; one run for the opened conversation; one run for the shorter waits), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, 113 standards, two possible points, both answered in the record of the change, One completed run on 27 December 2026, 113 standards, four points, all answered in the record of the change, One completed run on 27 December 2026 at 09:39 Pacific, 113 standards, six possible points, all answered in the record of the change; one sentence of the texts was changed, the code was not, One completed run on 27 December 2026, before the test results were in, 113 standards, no finding.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/new-since-your-last-visit/before-390.png, upgrades/side-effects/shots/new-since-your-last-visit/after-count-390.png, upgrades/side-effects/shots/new-since-your-last-visit/after-atleast-390.png, upgrades/side-effects/shots/new-since-your-last-visit/after-searching-390.png, upgrades/side-effects/shots/new-since-your-last-visit/before-1280.png, upgrades/side-effects/shots/new-since-your-last-visit/after-count-1280.png, upgrades/side-effects/shots/new-since-your-last-visit/after-atleast-1280.png, upgrades/side-effects/shots/new-since-your-last-visit/after-searching-1280.png. Opened conversation before: the messages stand there without a word on what is new. After: "3 new since your last visit" and the button "Jump to first new message" stand above them; one picture says "At least 3 new", one shows "Finding the first new message..." on its own line. Nothing is cut off or overlaps at either width.

## Member: The response reviewer that flagged correct claims is retired

- **Harm:** the built-in claim reviewer flagged accurate statements too often in testing.
- **Smallest change:** remove one specialist and update the default guide, the component list and the review tests.
- **Left out on purpose:** the independent completion verifier, message delivery checks, shared context and history, and all other response reviewers.

### Summary of the change

Instar retired the built-in claim reviewer because it flagged accurate statements too often in testing. The separate checks for completion reports and outgoing messages remain in place.

### Decision-point inventory

The reviewer had its own entry in the response gate. The other reviewers still receive the same evidence and context.

### 1. Over-block

The removal adds no new reason to stop delivery.

### 2. Under-block

The retired reviewer will no longer flag errors it might have caught.

### 3. Level-of-abstraction fit

Simplest sound route: The response gate owns the built-in reviewer list.

### Framework generality

The reviewer list is shared across session engines.

### 4. Signal and authority

No change to permissions, deterministic delivery rules or the independent completion verifier. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The change removes one model judgment and introduces none.

### 5. Interactions

The URL and settling reviewers still have access to tool output. The original guide paragraph is updated only on an exact match.

### 6. External surfaces

The agent guide and public reviewer list change. Earlier decisions stay available.

### 7. Multi-machine posture

Each installation stops loading the retired reviewer when updated. Saved settings remain readable.

### 8. Rollback cost

Restore the previous release to restore the reviewer. Existing settings and history remain available.

### Conclusion

The old reviewer stops running. Other checks and their settings remain in place. Instar retired the built-in claim reviewer because it flagged accurate statements too often in testing. The separate checks for completion reports and outgoing messages remain in place.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The remaining reviewers can still run when an older configuration includes the retired setting.

### Evidence pointers

tests/unit/CoherenceGate.test.ts, tests/integration/claude-md-reference-layout-migration.test.ts, tests/e2e/review-conversation-context-lifecycle.test.ts, tests/unit/MessagingToneGate.test.ts and tests/e2e/completion-claim-sampling-lifecycle.test.ts. Instar retired the built-in claim reviewer because it flagged accurate statements too often in testing. The separate checks for completion reports and outgoing messages remain in place.

### Seen before

- **Searched:** reviewer registration, settings, hooks, model routing, tests and guides.
- **Found:** one built-in reviewer compared claims with the results it could see.
- **Differs:** the completion verifier and the checks used when sending a message have their own callers.

### Constitution check

One completed run, 113 standards, two possible points, both answered here. None changed the code.

- **Is retiring the reviewer the simplest route, or would the missing evidence have made it useful?** That was tried before the decision, with the results of the tools supplied. The reviewer still flagged accurate statements too often. Supplying the evidence would add work and keep the same finding. The separate checks for completion reports and outgoing messages remain in place.
- **Does the text rest on figures that cannot be compared?** No. The text names no figures. It says only that the reviewer flagged accurate statements too often in testing.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author.

**Verdict:** PASS on the code and final documentation revision.

The reviewer checked the production caller, the old configuration, the remaining critical checks, context isolation and the separate sending path. The updater replaces only the exact shipped paragraph. A local edit stays in the saved copy of the old guide. After the first reading, only one README line and one test changed, the test in the same way in both versions. The reviewer compared both and confirmed that the comparison version keeps the prior test settings. Later one more test file changed, after a run had shown that its setup needs two enabled reviewers and had one left. A second reviewer is enabled there and the made-up answer of one case belongs to it. No assertion changed, and the reviewer passed that version too.

Tier 1. Runtime file: src/core/CoherenceGate.ts, src/core/reviewers/claim-provenance.ts, src/core/PostUpdateMigrator.ts, src/scaffold/templates.ts, README.md and the two public review guides. Test file: tests/unit/CoherenceGate.test.ts, tests/integration/claude-md-reference-layout-migration.test.ts, tests/e2e/review-conversation-context-lifecycle.test.ts, tests/unit/MessagingToneGate.test.ts and tests/e2e/completion-claim-sampling-lifecycle.test.ts.

- **Harm removed.** The built-in claim reviewer flagged accurate statements too often in testing.
- **Smallest change.** Remove one specialist and update the default guide, the component list and the review tests.
- **Left out on purpose.** The independent completion verifier, message delivery checks, shared context and history, and all other response reviewers.
- **Over-block and under-block.** Accurate messages no longer receive this finding.
- **Failure.** An old setting for this reviewer has no effect on the remaining checks.
- **Does the server wait?** No new work runs when a message is sent.
- **Layer and authority.** No change to permissions, deterministic delivery rules or the independent completion verifier. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation stops loading the retired reviewer when updated. Saved settings remain readable.
- **External surfaces.** The agent guide and public reviewer list change. Earlier decisions stay available.
- **Rollback.** Restore the previous release to restore the reviewer. Existing settings and history remain available.
- LIVE: on installation

### Seen before

- **Searched:** reviewer registration, settings, hooks, model routing, tests and guides.
- **Found:** one built-in reviewer compared claims with the results it could see.
- **Differs:** the completion verifier and the checks used when sending a message have their own callers.

### Constitution check

One completed run, 113 standards, two possible points, both answered here. None changed the code.

- **Is retiring the reviewer the simplest route, or would the missing evidence have made it useful?** That was tried before the decision, with the results of the tools supplied. The reviewer still flagged accurate statements too often. Supplying the evidence would add work and keep the same finding. The separate checks for completion reports and outgoing messages remain in place.
- **Does the text rest on figures that cannot be compared?** No. The text names no figures. It says only that the reviewer flagged accurate statements too often in testing.

### Framework generality

The reviewer list is shared across session engines.

## Member: A word match no longer files a blocker by itself

- **Harm:** A small check reads each message that the agent sends. When a sentence looks like “I cannot do this”, it reminds the agent to try first, and it also puts the message on the list of blockers. Most of these messages were no blockers: of 50 that were read on 27 December 2026, 47 were ordinary messages. Nobody worked on them, and the few real blockers were lost among them.
- **Smallest change:** The check keeps its reminder, word for word, and stops writing to the list. One line comes at the end of the reminder: a ready command that puts a real blocker on the list, with the words of the message filled in. Nothing is stored until the agent runs it.
- **Left out on purpose:** The entries that are already on the list stay as they are; nothing is deleted and nothing is marked as solved. How the Plans page shows them is a change of its own that is already ordered. Recording a blocker by hand, the proof that is asked before one is settled, the new look at settled ones and the checks on outgoing messages are not touched.

### Summary of the change

A word match reminds the agent and no longer stores anything. A blocker is recorded on purpose.

### Decision-point inventory

Is this a real obstacle? Before, a match of words decided it. Now the agent decides it, after it has tried, with the whole conversation in view. What holds that judgment: the checklist that comes with every match, the proof that is asked before a blocker is settled, and the check on outgoing messages. Contrasting cases: “I cannot find anything wrong” is no obstacle; a door that only the owner can open is one.

### 1. Over-block

None. No message is held or changed.

### 2. Under-block

A real blocker that the agent does not record is not on the list. Before, it was there, but among so many ordinary messages that it was not found. The checks on outgoing messages still refuse a false “I cannot”.

### 3. Level-of-abstraction fit

Simplest sound route: The change stands in the hook itself, the only place that opened entries from a word match.

### Framework generality

The hook is the same file for Claude Code and for Codex, and it is installed for both.

### 4. Signal and authority

No authority changes. The hook only shows a text, as before, and now it no longer writes. The command names the sign-in of the session by its variable and never shows its value. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The command uses the route that exists for recording a blocker, with the header it asks for. An entry then goes through the same steps as before. The words travel as data inside quotes, so nothing in a message can be run by the shell.

### 6. External surfaces

None is changed. The list of blockers on the Plans page gets fewer wrong entries.

### 7. Multi-machine posture

The command writes to the agent server on the same machine, as the hook did before. Nothing is asked of another machine.

### 8. Rollback cost

Reverting brings the automatic entries back at the next update. Nothing stored changes.

### Conclusion

The list of blockers holds what somebody put there on purpose. To be looked at after the installation: the number of entries that name this hook as their origin must stop growing. The entries that agents record on purpose are counted beside it: at least one in 30 days is expected, and none at all is a reason to look whether real blockers are lost. Both are read without changing anything.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A recorded blocker still needs proof before it can be settled. This change adds no open loop.

### Evidence pointers

tests/unit/deferral-detector-blocker-text.test.ts, tests/unit/instar-settings-hooks.test.ts. To be looked at after the installation: the number of entries that name this hook as their origin must stop growing. The entries that agents record on purpose are counted beside it: at least one in 30 days is expected, and none at all is a reason to look whether real blockers are lost. Both are read without changing anything.

### Seen before

- **Searched:** every place that opens a blocker, every text that tells an agent about it, the design papers, the measures for this list, and the tests of this hook.
- **Found:** the hook was the only place that opens one from a word match. The agents’ guide said in two places that this happens by itself, and one measure for the list expected a hundred new entries in two weeks. All three are corrected here. The design paper allows two ways, filing by itself or a ready command with the words filled in. This change goes over to the second.
- **Left as it is:** line 328 of docs/specs/AUTONOMY-PRINCIPLES-ENFORCEMENT-SPEC.md still says “auto-logged”. It is the approved plan of that time and is not rewritten.
- **Found while trying it:** the hook took only the first line of a message. The ready command would have carried half a sentence, so this is repaired here.
- **Existing agents:** the hook file is written again at every update, and so are the guide’s reference files. No other step is needed.

### Constitution check

One completed run on 27 December 2026, 113 standards, four points. Each is answered here.

- **No Manual Work:** a real blocker is lost if the agent does not run the ready command. That is true, and it is said in the record. Before, it was on the list, but among more than a thousand ordinary messages, where nobody found it. The reminder still comes at every match, the command is filled in, and the check on outgoing messages still refuses a false “I cannot”.
- **Observability:** the first text measured only that the automatic entries stop. The entries that agents record on purpose are now counted too, at least one in 30 days; none at all is a reason to look.
- **Migration Parity:** the hook file is written again at every update, and so are the reference files of the agents' guide. A case builds the guide as an update writes it. No other step is needed for existing agents.
- **Intelligence Infers, Keywords Only Guard:** the agent now judges whether an obstacle is real; before, a match of words did. The record names what holds that judgment and gives two contrasting cases. The word match only guards: it brings up the reminder.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the hook and then the whole difference on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head 37fbd3cf7274df8e21b00cac9e9f954792ed3c0e

1. The first reading found two sentences in the agents' guide that said the opposite of this change: that a blocker is logged by itself. Both are corrected, with a case that builds the guide as an update writes it.
2. It also found a measure that expected a hundred new entries in two weeks, which only the word match had made. It now expects at least one in 30 days.
3. The old design paper still has the old word in line 328. It is named in the record and stays as it was approved.
4. A newer test pins the first part of this hook. The reader looked at the condition that the pin guards: the first condition of the hook is unchanged, so nothing it would act on is left out. Only the pin is renewed.

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts, src/scaffold/templates.ts, src/data/feature-ladders.json, src/monitoring/BlockerLedger.ts. Test file: tests/unit/deferral-detector-blocker-text.test.ts, tests/unit/instar-settings-hooks.test.ts.

- **Harm removed.** A small check reads each message that the agent sends. When a sentence looks like “I cannot do this”, it reminds the agent to try first, and it also puts the message on the list of blockers. Most of these messages were no blockers: of 50 that were read on 27 December 2026, 47 were ordinary messages. Nobody worked on them, and the few real blockers were lost among them.
- **Smallest change.** The check keeps its reminder, word for word, and stops writing to the list. One line comes at the end of the reminder: a ready command that puts a real blocker on the list, with the words of the message filled in. Nothing is stored until the agent runs it.
- **Left out on purpose.** The entries that are already on the list stay as they are; nothing is deleted and nothing is marked as solved. How the Plans page shows them is a change of its own that is already ordered. Recording a blocker by hand, the proof that is asked before one is settled, the new look at settled ones and the checks on outgoing messages are not touched.
- **Over-block and under-block.** Nothing is blocked.
- **Failure.** If the server does not answer, or the list of blockers is switched off on this agent, the command says so and nothing is stored. The reminder is shown in every case.
- **Does the server wait?** No. The hook ends sooner than before, because it no longer waits for an answer of the server.
- **Layer and authority.** No authority changes. The hook only shows a text, as before, and now it no longer writes. The command names the sign-in of the session by its variable and never shows its value. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The command writes to the agent server on the same machine, as the hook did before. Nothing is asked of another machine.
- **External surfaces.** None is changed. The list of blockers on the Plans page gets fewer wrong entries.
- **Rollback.** Reverting brings the automatic entries back at the next update. Nothing stored changes.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that opens a blocker, every text that tells an agent about it, the design papers, the measures for this list, and the tests of this hook.
- **Found:** the hook was the only place that opens one from a word match. The agents’ guide said in two places that this happens by itself, and one measure for the list expected a hundred new entries in two weeks. All three are corrected here. The design paper allows two ways, filing by itself or a ready command with the words filled in. This change goes over to the second.
- **Left as it is:** line 328 of docs/specs/AUTONOMY-PRINCIPLES-ENFORCEMENT-SPEC.md still says “auto-logged”. It is the approved plan of that time and is not rewritten.
- **Found while trying it:** the hook took only the first line of a message. The ready command would have carried half a sentence, so this is repaired here.
- **Existing agents:** the hook file is written again at every update, and so are the guide’s reference files. No other step is needed.

### Constitution check

One completed run on 27 December 2026, 113 standards, four points. Each is answered here.

- **No Manual Work:** a real blocker is lost if the agent does not run the ready command. That is true, and it is said in the record. Before, it was on the list, but among more than a thousand ordinary messages, where nobody found it. The reminder still comes at every match, the command is filled in, and the check on outgoing messages still refuses a false “I cannot”.
- **Observability:** the first text measured only that the automatic entries stop. The entries that agents record on purpose are now counted too, at least one in 30 days; none at all is a reason to look.
- **Migration Parity:** the hook file is written again at every update, and so are the reference files of the agents' guide. A case builds the guide as an update writes it. No other step is needed for existing agents.
- **Intelligence Infers, Keywords Only Guard:** the agent now judges whether an obstacle is real; before, a match of words did. The record names what holds that judgment and gives two contrasting cases. The word match only guards: it brings up the reminder.

### Framework generality

The hook is the same file for Claude Code and for Codex, and it is installed for both.

## Member: A conversation says how much is new since your last visit

- **Harm:** the list shows how many messages are new, but opening the conversation makes that number go away at once. Then nothing tells where the new part begins, and one has to scroll back and search for it.
- **Smallest change:** an opened conversation keeps the number that stood in the list and shows it above the messages, with a button that jumps to the first new one.
- **Left out on purpose:** when a conversation counts as read, how it is counted and what is stored stay as they are. No summary is written and no model is asked.

### Summary of the change

chats.js keeps the row of the list as it was when the conversation opened, and shows its number and the jump. chats-model.js carries the place up to which was read.

### Decision-point inventory

One, by fixed rules: which message is the first after the place where reading stopped? Time and number decide. No text is interpreted and no model is asked.

### 1. Over-block

None. Nothing is held.

### 2. Under-block

When the place where one stopped reading is not known, or the list comes only after the conversation was marked as read, no line is shown.

### 3. Level-of-abstraction fit

Simplest sound route: the page that has both the list and the messages.

### Framework generality

The page speaks with the server, not with a framework. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

None. It shows a number and scrolls. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The jump uses the same loading of earlier messages as the button "Earlier messages". A search for the source of a request is paused when the jump is tapped.

### 6. External surfaces

One line and one button above the messages of an opened conversation. While it searches, a second line says so.

### 6b. Operator-surface quality

The line stands above the messages, where the eye goes first after opening. It says a number or honestly that only a smallest number is known. The button is 44 pixels high. No id and no command is shown, and nothing runs off the side at 390 or 1280 pixels.

### 6c. Delight the user

Nobody has to scroll back and guess where they stopped reading.

1. Clear visual hierarchy: how much is new, then the button, then the messages.
2. One obvious next action: the jump to the first new message.
3. Calm spacing and type: a quiet line and an outlined button with room between them; the search has its own line.
4. No internal ids or raw formatting: plain words only.
5. Polish matched across surfaces: phone and computer show the same line and the same button.

The pictures come from the real page in a real browser, against a small server with invented conversations.

- Before: upgrades/side-effects/shots/new-since-your-last-visit/before-390.png

![Before. Phone](shots/new-since-your-last-visit/before-390.png)

- Before: upgrades/side-effects/shots/new-since-your-last-visit/before-1280.png

![Before. Computer](shots/new-since-your-last-visit/before-1280.png)

- After: upgrades/side-effects/shots/new-since-your-last-visit/after-count-390.png

![After. Phone](shots/new-since-your-last-visit/after-count-390.png)

- After: upgrades/side-effects/shots/new-since-your-last-visit/after-count-1280.png

![After. Computer](shots/new-since-your-last-visit/after-count-1280.png)

- After, only a smallest number is known: upgrades/side-effects/shots/new-since-your-last-visit/after-atleast-390.png

![After, only a smallest number is known. Phone](shots/new-since-your-last-visit/after-atleast-390.png)

- After, only a smallest number is known: upgrades/side-effects/shots/new-since-your-last-visit/after-atleast-1280.png

![After, only a smallest number is known. Computer](shots/new-since-your-last-visit/after-atleast-1280.png)

- After, searching further back: upgrades/side-effects/shots/new-since-your-last-visit/after-searching-390.png

![After, searching further back. Phone](shots/new-since-your-last-visit/after-searching-390.png)

- After, searching further back: upgrades/side-effects/shots/new-since-your-last-visit/after-searching-1280.png

![After, searching further back. Computer](shots/new-since-your-last-visit/after-searching-1280.png)

### 7. Multi-machine posture

The number and the place come with the list, also for a conversation that lives on another machine. Nothing new is stored on any machine.

### 8. Rollback cost

Revert the commit. No stored data changes.

### Conclusion

In a real browser with invented conversations, an opened conversation says what is new and leads to it. It has not been seen on a live agent yet. Nothing was counted. That the number goes away on opening was read in the code of the page.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One tap loads at most five earlier pages and then stops.

### Evidence pointers

tests/unit/console-chats-page.test.ts. Nothing was counted. That the number goes away on opening was read in the code of the page.

### Seen before

- **Searched:** the page, the route that gives the list, the marks for read messages, and earlier changes.
- **Found:** the list already carries the number and the place up to which one has read; the page dropped both when it opened.
- **Not a repeat:** main shows neither in an opened conversation; four new cases show it.
- **Honest limit:** shown in a real browser with invented messages, not on a live agent yet.

### Constitution check

One completed run, 113 standards, six possible points, answered here; one sentence of the texts was changed, the code stays.

- **At most five earlier pages.** Five is not the end of the search. After five pages the page says "Tap again to keep looking farther back", and the next tap goes on from there. The number only stops one tap from loading a long conversation without an end. It was chosen, not measured.
- **Twenty seconds.** This is not a new limit. The request for the list already ends after twenty seconds on main; the mark for "read" waits for that same request. If the list comes later, the mark goes out and this visit shows no line.
- **"New messages" without a number.** Checked in the counting rule of the server. The reader's own newest message ends the count, so a conversation with only own messages gives zero without "more", and then no line appears. Zero with "more" remains only when the conversation had activity after the last visit and none of the newest messages can be counted for this person. "New messages" without a number is right there. If the first of them cannot be shown, the button says that it is unavailable.
- **"Not applicable" on the ladder.** The ladder is for abilities that act by themselves and earn trust step by step. This line shows a number, and the button scrolls. Neither decides or changes anything, so there is nothing to be promoted.
- **Nothing is counted.** Right, and the record says so. Whether a jump found its message is told to the person at once: it lands there, asks for another tap, or says that it did not work. How often it is used is not measured, and no saving of time is claimed.
- **Not shown on a live agent yet.** Right. The conclusion now says that it was shown with invented conversations. To be looked at after the installation: one conversation with new messages, opened once on our own agent.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference on 27 December 2026.

**Verdict:** PASS on the code

1. The place of the last visit is taken from the list before the page reports the newest message as read. While the first list is still loading, the report waits for it. A failed or hanging list only delays the report, for at most twenty seconds, and never prevents it.
2. The order used for "after the last visit", time and then number, is the same as the server's own.
3. If no row was there when the report went out, nothing is shown later in the same visit. So a message that comes during a visit never appears as "since your last visit". This was found in the first reading and repaired, with its own case.
4. "At least 0 new" could appear. Now it says "New messages since your last visit". This too was found in the first reading and repaired, with its own case. The jump loads up to five earlier pages for one tap and ends when no earlier page is left.
5. Later on 27 December 2026 the change was laid on a newer main, because one heading in the test file had been renamed there. The reader compared both versions line by line and confirmed that the pass holds. The first run on it had one red case: the made-up list row lacked a field that the server always sends, so the line could not appear. One line of test data was corrected, the page stayed the same, and the reader confirmed the pass once more.
6. The run together with other waiting changes on 27 December 2026 found a real fault: when the first request for the messages failed, or a regular refresh was faster than it, a person saw the messages, but the button "Jump to first new message" stayed grey for the whole visit. The second way needs no failure at all; it can meet an ordinary opening. A control run of the earlier version on a newer main shows it: the three ordinary cases and the new one are red there. Six lines repair both ways, with their own case that taps the button. The reader read them on a newer main: PASS. One rare gap was named and left: after an empty first answer the button can stay grey until the conversation is opened again.

**Pictures reviewed (Dashboard Makeover, which did not write the change):** before-390.png, after-count-390.png, after-atleast-390.png, after-searching-390.png, before-1280.png, after-count-1280.png, after-atleast-1280.png and after-searching-1280.png, opened by the reviewer of the pictures on 27 December 2026: PASS. A first look asked for room between the number and the button and for the search message on its own line; both are there in the second look, at both widths. The conversations in them are invented.

Tier 1. Runtime file: dashboard/console/chats.js, dashboard/console/chats-model.js. Test file: tests/unit/console-chats-page.test.ts.

- **Harm removed.** The list shows how many messages are new, but opening the conversation makes that number go away at once. Then nothing tells where the new part begins, and one has to scroll back and search for it.
- **Smallest change.** An opened conversation keeps the number that stood in the list and shows it above the messages, with a button that jumps to the first new one.
- **Left out on purpose.** When a conversation counts as read, how it is counted and what is stored stay as they are. No summary is written and no model is asked.
- **Over-block and under-block.** Over-block: none. Under-block: without a known place where reading stopped, the line does not appear.
- **Failure.** If the first request for the messages fails or is overtaken by a regular refresh, the button stays grey until a refresh brings the messages; then it works. If earlier messages cannot be loaded, the page says so and the button can be tapped again. One rare gap stays: if the first successful answer is empty and messages come only later in the same visit, the button may stay grey until the conversation is opened again.
- **Does the server wait?** The mark for "read" waits for the list, if the list is just being loaded, so that the number is not lost. A failed or hanging list delays that mark by at most twenty seconds and never prevents it.
- **Layer and authority.** None. It shows a number and scrolls. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The number and the place come with the list, also for a conversation that lives on another machine. Nothing new is stored on any machine.
- **External surfaces.** One line and one button above the messages of an opened conversation. While it searches, a second line says so.
- **Rollback.** Revert the commit. No stored data changes.
- LIVE: on with the installation.

### Seen before

- **Searched:** the page, the route that gives the list, the marks for read messages, and earlier changes.
- **Found:** the list already carries the number and the place up to which one has read; the page dropped both when it opened.
- **Not a repeat:** main shows neither in an opened conversation; four new cases show it.
- **Honest limit:** shown in a real browser with invented messages, not on a live agent yet.

### Constitution check

One completed run, 113 standards, six possible points, answered here; one sentence of the texts was changed, the code stays.

- **At most five earlier pages.** Five is not the end of the search. After five pages the page says "Tap again to keep looking farther back", and the next tap goes on from there. The number only stops one tap from loading a long conversation without an end. It was chosen, not measured.
- **Twenty seconds.** This is not a new limit. The request for the list already ends after twenty seconds on main; the mark for "read" waits for that same request. If the list comes later, the mark goes out and this visit shows no line.
- **"New messages" without a number.** Checked in the counting rule of the server. The reader's own newest message ends the count, so a conversation with only own messages gives zero without "more", and then no line appears. Zero with "more" remains only when the conversation had activity after the last visit and none of the newest messages can be counted for this person. "New messages" without a number is right there. If the first of them cannot be shown, the button says that it is unavailable.
- **"Not applicable" on the ladder.** The ladder is for abilities that act by themselves and earn trust step by step. This line shows a number, and the button scrolls. Neither decides or changes anything, so there is nothing to be promoted.
- **Nothing is counted.** Right, and the record says so. Whether a jump found its message is told to the person at once: it lands there, asks for another tap, or says that it did not work. How often it is used is not measured, and no saving of time is claimed.
- **Not shown on a live agent yet.** Right. The conclusion now says that it was shown with invented conversations. To be looked at after the installation: one conversation with new messages, opened once on our own agent.

### Framework generality

The page speaks with the server, not with a framework. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

## Member: Four test files stop waiting for time that none of their checks is about

### What this change holds

Harm. Every change waits for one complete test run. Four test files in it sit still for about ninety seconds together (calculated from the code): they wait for a pause of the program that none of their checks is about.
Smallest change. The stall test uses an option that already exists. The two notice tests read their settings four times a second instead of every five seconds, through one new option in the code that only the test sets. Two waits for a lock in the browser test end at once.
Left out. The tests whose waiting is the proof stay as they are, among them the first real retry of a held message.

### Decision points

None. The pause between two reads is a number; what a read decides is unchanged.

### Over-block and under-block

None: nothing is refused that was allowed before.

### Failure modes

A shorter wait can let a test pass for the wrong reason. Therefore each kind of shortened wait was tried against a program broken on purpose, and the test turned red. One thing goes, by chance and not by plan: with the longer wait a notice case sometimes also met the five-second maintenance pass of the sender; no case ever asked for that. If somebody set the new option in production, settings would be read more often than needed; nothing sets it.

### Self-action

None.

### Class-Closure Declaration

`unbounded-self-action`: n/a, a pause that exists gets an option for the tests and its default is unchanged.

### Signal vs authority

No check is added or changed. The option only sets how long the reader pauses.

### Multi-machine posture

unified: the same code on every machine; the option is unset everywhere outside the tests. It holds no state.

### Team posture

There is no new permission.

### Rollback cost

Take the commit back. Nothing is stored.

### Seen before

- **Searched:** the options of the sender, of the stall helper and of the browser script, and the tests that use them.
- **Found:** the stall helper already has the option; the sender already has one of the same kind for its first self-test (canaryStartupDelayMs); the browser script already takes a wait of zero.
- **Differs:** one option more, of the same kind and in the same place.

### Constitutional review

One run on 27 December 2026, before the test results were in: 113 standards, no finding.

### Second-pass review

**simplestRobustRoute** Outcome: a complete run no longer waits for these pauses. Failure prevented: ninety seconds of idle test time for every change that lands. Simpler route: a false clock in the notice tests would also move the clocks of the real worker threads they start, so it proves less. Guard: the default stays five seconds, and deliberate faults show that the tests still see what they are for; one planned fault stays unnoticed, as it was before this change.

**Reviewer:** One reader who did not write it (session No Security Stalls), 27 December 2026, on 5daaa482f4ca, PASS: "I looked for a test that now passes for the wrong reason and found none." The notice tests still ask for a real read that began after the start, and changes come from the file check that already ran every 0.25 s. No case looks at the pause of the stall helper; StallTriageNurse-enhancements.test.ts tests that pause itself. The first browser call of each case still waits one second and is refused. Two comments were out of date; they are corrected in the sealed version, which differs from the read one only in comments.
