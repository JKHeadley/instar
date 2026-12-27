# Side-Effects Review — Group: old notices close, lasting wishes survive a slow server, and an unused helper is gone

**Version / slug:** `group-old-notices-close-and-wishes-stay`

**Change class:** capability — ladder: not applicable: removes an unused helper and corrects two faults without adding a new switch

1. **Harm, one per member:** (1) On 27 December 2026 the attention list held open notices saying that a session might be stuck, although these sessions had ended. Nothing ever closed such a notice, so the list showed worries that were over. (2) On a very busy machine the server sometimes answers a starting session too late. The session then went on without the lasting wishes of its operator, and no line said so. Seen in December 2026. (3) The public component list described an unused helper, and its private tests could be mistaken for tests of the real setup command.
2. **Smallest change:** (1) The part that writes these notices also closes them, when the session makes progress again or when it has ended. No message is sent and no session is touched. LIVE: on with the installation. (2) One kept answer for each conversation and one reader in the start scripts. LIVE: on with the installation. (3) The unused helper, its own tests, its registry entry and its name in the component list are removed. LIVE: on installation.
3. **Left out:** (1) The notice about a terminal service that does not answer stays as it is. When a notice is written, and what it says, does not change. (2) How long a start waits (four seconds), which wishes are learned, their order and who may see them stay as they are. (3) The working join command, machine pairing, the setup wizard and stored registrations.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A notice that a session might be stuck closes when the session goes on or has ended | group-old-notices-close-and-wishes-stay.md | upgrades/side-effects/old-notices-close-and-wishes-stay.eli16.md |
| A session gets the wishes as they stood last time, or one line that they are missing | group-old-notices-close-and-wishes-stay.md | upgrades/side-effects/old-notices-close-and-wishes-stay.eli16.md |
| The list of components names only what really runs | group-old-notices-close-and-wishes-stay.md | upgrades/side-effects/old-notices-close-and-wishes-stay.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one closes notices whose cause is over, one gives a starting session its lasting wishes although the server is late, and one removes a helper that nothing calls, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the notices a revert does. For the wishes a revert does. For the removed helper a revert does.

## Side-effects questions

1. **Over-block:** A kept list is dropped when any file behind it changes, even if that change has nothing to do with the wish that matters.
2. **Under-block:** After a restart one more round is needed before progress is seen, so a notice can stay open a little longer. After a change of the owner, or when a second person was added a short time ago, an old list can still be used until the next request for the wishes, at most a day, and only if the server is too slow at exactly that start.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** By fixed rules the watcher closes only its own notices; it never ends a session. The wishes stay signals; an old list is named as old and approves nothing, and the server alone decides who may see it. No access or approval rule changes with the removed helper. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The general rules of the attention list for closing old notices stay as they are; a notice marked as lasting or about security is refused by the store itself. The kept list is compared with the four files it was made from, so a wish that was taken back does not return. The join command and the pairing paths do not depend on the removed helper.
6. **External surfaces:** The attention list shows fewer open notices, and a closed one carries its reason, "The session ended." or "The session made progress again."; The start text can hold a line that the list is from an earlier time, or that the wishes could not be loaded; new private files lie in state/last-wishes/, readable only for the agent; The public architecture page names one component fewer.
7. **Multi-machine posture:** Each machine closes only its own notices; the list is not copied between machines. The kept wishes belong to one machine and are never sent. The same command joins a machine as before.
8. **Rollback cost:** revert the commit, or one member's files. Notices already closed stay closed; new ones stay open as before. The folder state/last-wishes/ can be removed after a revert; nothing else reads it. The unused helper and its tests come back.

## Framework generality

The notice is about a session as such, the same for claude-code, codex-cli, gemini-cli or another framework. The wishes: claude-code reads them at the start and after a long conversation was shortened; codex-cli, gemini-cli and other frameworks read the same block at the start. No engine, neither claude-code, codex-cli, gemini-cli nor another framework, calls the removed helper.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The notices: joined with main, all 2222 cases of the 122 named files pass, 1917 unit, 51 integration and 254 end-to-end; 10 more are switched off in main itself. Without the change exactly the three planned cases fail.
- The wishes: joined with main, all 4980 cases of the 254 named files pass, 3740 unit, 667 integration and 573 end-to-end; 9 more need the built program and run in the full check. Without the change exactly the three planned cases fail.
- The unused helper: joined with main, all 156 cases of the 22 named files pass, 151 unit and 5 integration, none skipped. No case can fail before a removal of something that nothing calls.

## 6b. Operator-surface quality

No page changes with the notices; fewer stand open. No page changes with the wishes. No page of the dashboard changes with the removed helper.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Each round of the existing watcher looks once at its own open notices. Keeping the wishes starts nothing by itself. The removed helper started nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The store already had a way to close a notice; this part never used it. The scripts skipped an empty answer in silence; nothing kept an answer before. The join command has its own way; the helper was a second one without a caller.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the notices; one run for the wishes; one run for the unused helper), every run completed; every point is answered in the member's record: one possible point for the notices, answered in the record, nine possible points for the wishes, one of them right and repaired, all answered in the record, no possible point for the unused helper.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A notice about a stalled session closes itself

- **Harm:** on 27 December 2026 the attention list held open notices saying that a session might be stuck, although these sessions had ended. Nothing ever closed such a notice, so the list showed worries that were over.
- **Smallest change:** the part that writes these notices also closes them: when the session makes progress again, or when it has ended. No message is sent and no session is touched.
- **Left out on purpose:** the notice about a terminal service that does not answer stays as it is. When a notice is written, and what it says, does not change.

### Summary of the change

StaleSessionBackstop closes its own notices in the attention store when their session has ended or goes on. The server hands it the store.

### Decision-point inventory

One, by fixed rules: is the session gone, or did it make progress? No text is interpreted and no model is asked.

### 1. Over-block

None. No session and no message is held.

### 2. Under-block

After a restart the first look is only a starting point. Progress is seen on the next one, so a notice can stay open one round longer.

### 3. Level-of-abstraction fit

Simplest sound route: the part that writes the notice and knows when its cause is over.

### Framework generality

The notice is about a session as such. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

The watcher may now close its own notices. It matches the number of the session and of the notice, and it can close no other kind. It never ends a session. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The general rules of the attention list for closing old notices stay as they are. A notice marked as lasting or about security is refused by the store itself.

### 6. External surfaces

The attention list shows fewer open notices. A closed one carries its reason: "The session ended." or "The session made progress again."

### 7. Multi-machine posture

The list is kept by each machine for its own sessions and is not copied between machines. So a machine closes only its own notices.

### 8. Rollback cost

Revert the commit. Notices already closed stay closed; new ones stay open as before.

### Conclusion

A notice about a stalled session now ends when its cause ends. Open notices about ended sessions were seen on 27 December 2026.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The number of open notices of this kind can only fall by it. Each round looks once at the open notices.

### Evidence pointers

tests/integration/agent-health-lane.test.ts. Open notices about ended sessions were seen on 27 December 2026.

### Seen before

- **Searched:** the part that writes the notices, the store of the list, and earlier changes.
- **Found:** the store already has a way to close a notice when its cause is over; this part never used it.
- **Not a repeat:** main still leaves them open; three new cases show it.
- **Honest limit:** the notices were looked at once, on one machine.

### Constitution check

One completed run, 113 standards, one possible point, answered here; the code stays.

- **A notice that the store refuses to close would be tried again in every round.** That is so for a notice marked as lasting or about security. The watcher writes none of that kind: its notices are always ordinary ones about a session, and it looks only at notices with its own two marks. Should one be refused all the same, a try is one look into the memory of the server: it sends nothing, writes nothing and is made once in a round.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference on 27 December 2026.

**Verdict:** PASS on the code

1. The watcher is started by the server and reads the list of its own machine only, so a notice of another machine cannot be closed as ended.
2. When the terminal service does not answer, the round ends before anything is closed.
3. Closing goes through the way the store already has, and sends nothing.
4. A wrong closing costs little: a session that still stands still is reported again after its time.

Tier 1. Runtime file: src/monitoring/StaleSessionBackstop.ts, src/commands/server.ts. Test file: tests/integration/agent-health-lane.test.ts.

- **Harm removed.** On 27 December 2026 the attention list held open notices saying that a session might be stuck, although these sessions had ended. Nothing ever closed such a notice, so the list showed worries that were over.
- **Smallest change.** The part that writes these notices also closes them: when the session makes progress again, or when it has ended. No message is sent and no session is touched.
- **Left out on purpose.** The notice about a terminal service that does not answer stays as it is. When a notice is written, and what it says, does not change.
- **Over-block and under-block.** Over-block: none. Under-block: after a restart one more round is needed before progress is seen, so a notice can stay open a little longer.
- **Failure.** If the terminal service does not answer, nothing is closed. If the state of one session is unclear, its notice stays open.
- **Does the server wait?** No.
- **Layer and authority.** The watcher may now close its own notices. It matches the number of the session and of the notice, and it can close no other kind. It never ends a session. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The list is kept by each machine for its own sessions and is not copied between machines. So a machine closes only its own notices.
- **External surfaces.** The attention list shows fewer open notices. A closed one carries its reason: "The session ended." or "The session made progress again."
- **Rollback.** Revert the commit. Notices already closed stay closed; new ones stay open as before.
- LIVE: on with the installation.

### Seen before

- **Searched:** the part that writes the notices, the store of the list, and earlier changes.
- **Found:** the store already has a way to close a notice when its cause is over; this part never used it.
- **Not a repeat:** main still leaves them open; three new cases show it.
- **Honest limit:** the notices were looked at once, on one machine.

### Constitution check

One completed run, 113 standards, one possible point, answered here; the code stays.

- **A notice that the store refuses to close would be tried again in every round.** That is so for a notice marked as lasting or about security. The watcher writes none of that kind: its notices are always ordinary ones about a session, and it looks only at notices with its own two marks. Should one be refused all the same, a try is one look into the memory of the server: it sends nothing, writes nothing and is made once in a round.

### Framework generality

The notice is about a session as such. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

## Member: Lasting wishes are there at the start of a session even when the server answers late

- **Harm:** on a very busy machine the server sometimes answers a starting session too late. The session then went on without the lasting wishes of its operator, and no line said so. Seen in December 2026.
- **Smallest change:** one kept answer for each conversation and one reader in the start scripts. No new route, no setting, no model call.
- **Left out on purpose:** how long a start waits (four seconds), which wishes are learned, their order and who may see them stay as they are.

### Summary of the change

lastWishes.ts keeps the whole block of GET /preferences/session-context for each conversation of the operator's own sessions (0600, folder 0700), with size and time of the four source files taken before the answer was made. Only a list with code 200 is an answer with wishes. Without an answer they use the kept block only for the operator, the same conversation, under 24 hours and with unchanged sources; otherwise they print one line. A server that is still starting counts as one that did not answer. A feature that is off stays silent and removes what was kept.

### Decision-point inventory

Two, both by code: did the server answer at all, and may the kept list still be used.

### 1. Over-block

Nothing is blocked. A kept list can be left out although it is still right, because any change of a source file ends it.

### 2. Under-block

After a change of the owner the old list can still be used until the next request for the wishes, at most a day. The same holds for a session without a named reader when a second person was added a short time ago. Both need a server that is too slow at exactly that start.

### 3. Level-of-abstraction fit

Simplest sound route: the server decides who may see the wishes and writes the list; the scripts only compare and show.

### Framework generality

claude-code: at the start and after a compaction. codex-cli and gemini-cli read the same block at the start.

### 4. Signal and authority

None. The wishes are signals as before. An old list is named as old, and no code reads it as an approval. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. Every step is decided by code.

### 5. Interactions

Four files count as sources: the learned wishes, the two lists of own sentences and the copies from other machines. If another source is added to the route one day, it has to be added there too. Another change of the start scripts must not be joined without a look at both.

### 6. External surfaces

The start text can hold the line "The server did not answer in time. This is the list as it stood on …" inside the list, or one line that the wishes could not be loaded. New private files in state/last-wishes/, readable only for the agent. No route is new, and the answer of GET /preferences/session-context is unchanged.

### 7. Multi-machine posture

The kept answers belong to one machine and are never sent. Each machine keeps its own, made from its own files. A conversation that moves to another machine has no kept answer there until that server has answered once.

### 8. Rollback cost

Revert the commit and install; the folder state/last-wishes/ can then be removed, nothing else reads it.

### Conclusion

A late server no longer costs a session the wishes of its operator without a word. What was taken back does not return, and apart from the narrow case under 2 nobody else gets the text. Tried with invented wishes, the real text of the script and a small stand-in server: all 24 checks passed, among them an answer after five seconds, a server that is still starting, a wish taken back, another person, another conversation and an answer older than a day.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

### Evidence pointers

tests/e2e/session-hooks-full-run-injections.test.ts, tests/integration/preferences-routes.test.ts. Tried with invented wishes, the real text of the script and a small stand-in server: all 24 checks passed, among them an answer after five seconds, a server that is still starting, a wish taken back, another person, another conversation and an answer older than a day.

### Seen before

- **Searched:** the two start scripts, the route that gives them the wishes, the readers of the wish files, the way other private state files are written.
- **Found:** the scripts skip an empty answer in silence. The server alone knows who may see the wishes, and it already tells the kinds of session apart.
- **Differs:** nothing kept an answer before. The scripts do not work out the wishes themselves; they only show what the server gave last time.

### Constitution check

One completed run, 113 standards, nine possible points, all answered here. One of them was right and changed the code.

- **Can a passing failure count as "switched off" and leave the session without a word?** Yes, and this was the point that was right. A server that is still starting answers every address with the same code as a feature that is off. The scripts now look at the answer itself: only the feature's own words count as off. A starting server counts as one that did not answer. Both are in the case that runs the two real scripts.
- **Can a former owner's wishes be shown, or a second person get them?** Only in the narrow case named under 2: the owner changes, or a second person is added, and within the same day the server is too slow at a start that comes before the next request. Closing it needs every session to say whose it is; that is a separate change with a date of its own.
- **Is "nobody else gets the text" too strong?** It was. The record now names the narrow case beside it.
- **Do size and time prove that a file is unchanged?** Not against somebody who sets them back on purpose. The time is compared to the nanosecond, and the program that takes a wish back always writes the file anew. Whoever can set times on these files can read them too.
- **Why a day, and not a judgment?** The day only limits how long an unchanged list may stand in for an answer. A script at the start of a session has no time to weigh, and the line says from when the list is, so the reader can judge.
- **Why four seconds?** That limit was there before and is not part of this change. Each start waits for several answers; a longer wait here would delay every start on a busy machine.
- **Must somebody remember to add a new source?** Yes, for a source that is a new file. It is written at the list itself and under 2. The list holds every file the answer is made from today.
- **Why only on one machine?** The kept answer is made from files of this machine and is compared with them. On another machine that comparison would say nothing. The learned wishes themselves are shared as before.
- **Do the other programs get it after a condensed conversation too?** Each program calls the same scripts at the same moments as before; this change adds no moment and removes none.

### Second-pass review

**Reviewer:** Ladder Operations and Context Budget. Neither of them built the change.

**Verdict:** PASS on the code from both, on 26 December 2026. The proof are the runs named in this record.

1. The kept answer is written by the server, which alone decides who may see the wishes. The scripts compare and show; they do not choose.
2. The state of the source files is read before the answer is made and compared again before it is kept, so an answer that was overtaken by a change is not kept.
3. The scripts tell a late server from one that says "off". Only the first one leads to the kept list or to the line.
4. A comparison of the owner inside the scripts was built and left out again: both reviewers found the limit named under 2 small enough, because it needs a change of owner and a late server within the same day.
5. The limits that remain are named under 2.

Tier 1. Runtime file: src/core/lastWishes.ts, src/core/PostUpdateMigrator.ts, src/server/routes.ts. Test file: tests/e2e/session-hooks-full-run-injections.test.ts, tests/integration/preferences-routes.test.ts.

- **Harm removed.** On a very busy machine the server sometimes answers a starting session too late. The session then went on without the lasting wishes of its operator, and no line said so. Seen in December 2026.
- **Smallest change.** One kept answer for each conversation and one reader in the start scripts. No new route, no setting, no model call.
- **Left out on purpose.** How long a start waits (four seconds), which wishes are learned, their order and who may see them stay as they are.
- **Over-block and under-block.** A kept list is dropped when any file behind it changes, even if the change has nothing to do with the wish that matters. Until the conversation asks again, a late server then means one line and no list.
- **Failure.** If the kept answer is missing or damaged, or cannot be written, the start shows the line and goes on. A failed write is only noted in the log; the answer of the server is not touched.
- **Does the server wait?** No. The start waits four seconds as before; the kept answer is one small file on the same disk.
- **Layer and authority.** None. The wishes are signals as before. An old list is named as old, and no code reads it as an approval. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The kept answers belong to one machine and are never sent. Each machine keeps its own, made from its own files. A conversation that moves to another machine has no kept answer there until that server has answered once.
- **External surfaces.** The start text can hold the line "The server did not answer in time. This is the list as it stood on …" inside the list, or one line that the wishes could not be loaded. New private files in state/last-wishes/, readable only for the agent. No route is new, and the answer of GET /preferences/session-context is unchanged.
- **Rollback.** Revert the commit and install; the folder state/last-wishes/ can then be removed, nothing else reads it.
- LIVE: on with the installation

### Seen before

- **Searched:** the two start scripts, the route that gives them the wishes, the readers of the wish files, the way other private state files are written.
- **Found:** the scripts skip an empty answer in silence. The server alone knows who may see the wishes, and it already tells the kinds of session apart.
- **Differs:** nothing kept an answer before. The scripts do not work out the wishes themselves; they only show what the server gave last time.

### Constitution check

One completed run, 113 standards, nine possible points, all answered here. One of them was right and changed the code.

- **Can a passing failure count as "switched off" and leave the session without a word?** Yes, and this was the point that was right. A server that is still starting answers every address with the same code as a feature that is off. The scripts now look at the answer itself: only the feature's own words count as off. A starting server counts as one that did not answer. Both are in the case that runs the two real scripts.
- **Can a former owner's wishes be shown, or a second person get them?** Only in the narrow case named under 2: the owner changes, or a second person is added, and within the same day the server is too slow at a start that comes before the next request. Closing it needs every session to say whose it is; that is a separate change with a date of its own.
- **Is "nobody else gets the text" too strong?** It was. The record now names the narrow case beside it.
- **Do size and time prove that a file is unchanged?** Not against somebody who sets them back on purpose. The time is compared to the nanosecond, and the program that takes a wish back always writes the file anew. Whoever can set times on these files can read them too.
- **Why a day, and not a judgment?** The day only limits how long an unchanged list may stand in for an answer. A script at the start of a session has no time to weigh, and the line says from when the list is, so the reader can judge.
- **Why four seconds?** That limit was there before and is not part of this change. Each start waits for several answers; a longer wait here would delay every start on a busy machine.
- **Must somebody remember to add a new source?** Yes, for a source that is a new file. It is written at the list itself and under 2. The list holds every file the answer is made from today.
- **Why only on one machine?** The kept answer is made from files of this machine and is compared with them. On another machine that comparison would say nothing. The learned wishes themselves are shared as before.
- **Do the other programs get it after a condensed conversation too?** Each program calls the same scripts at the same moments as before; this change adds no moment and removes none.

### Framework generality

claude-code: at the start and after a compaction. codex-cli and gemini-cli read the same block at the start.

## Member: An unused helper for connecting agents is gone

- **Harm:** the public component list described an unused helper and its private tests could be mistaken for tests of the real setup command.
- **Smallest change:** remove the unused helper, its isolated tests, its registry entry and test exemption, and its name from the component list.
- **Left out on purpose:** the working join command, machine pairing, setup wizard and stored registrations.

### Summary of the change

Remove a helper with no production callers.

### Decision-point inventory

The command and the helper had independent implementations.

### 1. Over-block

No working connection path is removed.

### 2. Under-block

The remaining code still undergoes the same checks.

### 3. Level-of-abstraction fit

Simplest sound route: The change removes a source file and its references.

### Framework generality

No session engine invokes this helper.

### 4. Signal and authority

No access or approval rules change. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model makes a decision here.

### 5. Interactions

The command and pairing paths do not depend on this helper.

### 6. External surfaces

The architecture guide omits an unused component.

### 7. Multi-machine posture

The same command still joins a machine on every supported platform.

### 8. Rollback cost

Revert and reinstall. No data migration is required.

### Conclusion

Existing connections and new joins work through the same paths as before. No production call sites appeared in the source search. The removed test file contained 440 lines for this helper alone.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The public list and registry no longer name the unused file.

### Evidence pointers

tests/unit/agent-connector.test.ts, tests/unit/security.test.ts, tests/unit/state-authority-census.test.ts, tests/unit/joinDir.test.ts. No production call sites appeared in the source search. The removed test file contained 440 lines for this helper alone.

### Seen before

- **Searched:** imports, exported functions, command handlers, package entry points and tests.
- **Found:** the Git helper had no production caller. Network codes appeared only in a comment.
- **Differs:** the join command has its own implementation.

### Constitution check

One completed run, 113 standards, no possible point.

### Second-pass review

**Reviewer:** Ladder Operations. They did not build the change.

**Verdict:** PASS on the code, on 27 December 2026.

1. Neither the file nor one of its exported functions is called anywhere in the program.
2. The deleted tests covered only the removed file.
3. The registry entry, the exemption in one test and the name in the public list belonged to it.
4. Three old design pages that name it stay as they were, because they tell the history.

Tier 1. Runtime file: src/core/AgentConnector.ts, src/data/state-coherence-registry.json, site/src/content/docs/architecture/under-the-hood.md. Test file: tests/unit/agent-connector.test.ts, tests/unit/security.test.ts, tests/unit/state-authority-census.test.ts, tests/unit/joinDir.test.ts.

- **Harm removed.** The public component list described an unused helper and its private tests could be mistaken for tests of the real setup command.
- **Smallest change.** Remove the unused helper, its isolated tests, its registry entry and test exemption, and its name from the component list.
- **Left out on purpose.** The working join command, machine pairing, setup wizard and stored registrations.
- **Over-block and under-block.** The public component list is shorter.
- **Failure.** Existing setup errors still come from the working join command.
- **Does the server wait?** No additional steps or background work.
- **Layer and authority.** No access or approval rules change. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The same command still joins a machine on every supported platform.
- **External surfaces.** The architecture guide omits an unused component.
- **Rollback.** Revert and reinstall. No data migration is required.
- LIVE: on installation

### Seen before

- **Searched:** imports, exported functions, command handlers, package entry points and tests.
- **Found:** the Git helper had no production caller. Network codes appeared only in a comment.
- **Differs:** the join command has its own implementation.

### Constitution check

One completed run, 113 standards, no possible point.

### Framework generality

No session engine invokes this helper.
