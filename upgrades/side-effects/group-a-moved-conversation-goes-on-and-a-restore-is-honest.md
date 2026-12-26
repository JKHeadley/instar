# Side-Effects Review — Group: a moved conversation goes on, a restore promises only what is there, old agent cards can go, projects carry their topic names, and three unused parts are removed

**Version / slug:** `group-a-moved-conversation-goes-on-and-a-restore-is-honest`

**Change class:** correction — corrects: observed: on 25 December 2026, in two of two test moves of a Codex conversation, the messages behind the one being answered stood still; one move was watched to its end, after 15 minutes; nothing but tests has loaded three modules since May 2026, while three pages described them as parts of the system; on 25 December 2026 a reading of the setup wizard found that it promises "all its memories" after looking only whether three files are there; on 25 December 2026 nine withdraw calls on one installation were refused with 409 not-withdrawable for never-started cards of the agent that read needs-approval; on 25 December 2026 an owner who asked for the projects got a list under internal record names — surface: after a conversation moves to another machine, the next messages are answered at once and the code and three pages of the documentation and the setup wizard, the greeting after a restore from GitHub and the agent can take its own never-started card off the Work Board also when the card waits for an approval and an agent that is asked which projects there are answers with the names of the Telegram topics

1. **Harm, one per member:** (1) A Codex conversation moved to another machine while Codex was answering. The old machine gave the answer, but on the new one that message still counted as being answered, and every later message waited behind it. Seen in two of two test moves on 25 December 2026; the one that was watched to its end took 15 minutes. It can only happen where the Codex delivery reader is switched on, which is not so in daily use today. (2) No failure is claimed. Three modules were written in May 2026 and never connected; no program file loads them. Every full run still compiles and tests them: 388 lines of program and 297 lines of tests that load nothing else. Three pages described them as parts of the system. (3) After a restore from GitHub the wizard looks whether three files are there and then says "restored with all its memories and identity intact". The copy on GitHub normally has no open promises, no settings, no sign-ins and no past conversations. Whoever believes the sentence may wipe the old machine and lose them. Found by reading on 25 December 2026; nobody has reported it. (4) An old card that the agent opened for its own work and never started cannot be ended by anybody when it was opened with a recommendation: it reads "needs approval", and the withdraw call takes only "not started". Nine such calls were refused on 25 December 2026, each for a card whose owner had already called it done or not wanted. (5) The owner of an agent asked which projects there are and got a list under internal names. Seen once, on 25 December 2026.
2. **Smallest change:** (1) When the first message of the new conversation may go ahead, a moved message that was already typed on the old machine gets the end state "unknown" at once, the one it got after 15 minutes before. (2) The three files and the tests that load nothing else are deleted, and what names them is corrected. In the rest of the program only two comments change. (3) Both greetings name what came back, name what the copy usually leaves out, and say where to look for it. (4) The withdraw call also takes such a card when nothing ever happened on it: no act of a person, no hand-over, no evidence, no claim. The card is kept and one call puts it back. (5) The guide row for project questions, in its short and its full form, says that each project is listed under the exact name of its Telegram topic, with emoji and link, and that the project records give only the status. A project without a topic is listed as having none.
3. **Left out:** (1) the order of the steps in a move, messages that were only waiting, and conversations that did not move. (2) a cure for the short time in which an old session may still answer after its machine has returned; its owner decided to accept that time for the present. (3) the steps of the restore, the check of the three files, the other ways to restore or to pair a machine, and what is backed up. (4) cards with a start on record, any closing by the server itself, and a new status, route or setting. (5) a check on outgoing messages, a new route, and new names for the project records.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A message that was already typed on the old machine is closed when the conversation starts on the new one | group-a-moved-conversation-goes-on-and-a-restore-is-honest.md | upgrades/side-effects/a-moved-conversation-goes-on-and-a-restore-is-honest.eli16.md |
| Nothing but tests loaded them, so three modules and their tests go | group-a-moved-conversation-goes-on-and-a-restore-is-honest.md | upgrades/side-effects/a-moved-conversation-goes-on-and-a-restore-is-honest.eli16.md |
| The greeting after a restore names what is there and what the copy usually leaves out | group-a-moved-conversation-goes-on-and-a-restore-is-honest.md | upgrades/side-effects/a-moved-conversation-goes-on-and-a-restore-is-honest.eli16.md |
| An agent can put away its own old card that never started | group-a-moved-conversation-goes-on-and-a-restore-is-honest.md | upgrades/side-effects/a-moved-conversation-goes-on-and-a-restore-is-honest.eli16.md |
| An agent lists projects under the exact names of their Telegram topics | group-a-moved-conversation-goes-on-and-a-restore-is-honest.md | upgrades/side-effects/a-moved-conversation-goes-on-and-a-restore-is-honest.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** The short time in which an old session may still answer after its machine has returned remains, as its owner decided. The greeting after a restore is general and does not look into the copy of this one agent. The agent can now take back a card for which an approval was once meant, but only its own inward card that no person ever touched; the reason stays in the history. Old agent cards that were started, or that a person opened, are still not put away by the agent. The row about projects is a rule in words, not a lock: an agent can still answer from memory.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A moved message that was only waiting is delivered as before; only one that was already typed on the old machine is closed. The three removed parts were loaded by tests alone, so no running part loses anything. The text comes with the package and the wizard reads it there. The sweep that archives cards with a finished promise still takes only cards that read "not started", and the check runs again inside the write, so a hand-over or a tap that comes first keeps the card. The route for the topics exists and is read only; the update writes the guide anew from the template, and agents that chose the layout "full" keep the older row until their guide is renewed.
6. **External surfaces:** none for the moved message: the reader of Codex deliveries is an inner part; three pages of the documentation and one specification no longer name the removed parts; two greetings after a restore from GitHub have other words, one in the terminal and one in the chat; the withdraw call of the work board answers 200 where it answered 409, for an agent's own card that never started; what the owner reads after asking for the projects.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No data migration. Nothing stored refers to the three removed parts; the setup wizard comes with every new version, and the update writes the guide anew.

## Framework generality

The session manager asks for this only where the reader for Codex deliveries is switched on; sessions with claude-code and gemini-cli take the same way as before. The greeting of the setup wizard, the cards, the guide row and the three removed parts do not depend on the program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The moved message: without the repair 1 of 5 cases of the test file passes and exactly the four planned ones fail; with it all 115 cases of nine test files pass (113 unit, 2 integration). Codex itself is not started, and no conversation is moved between two real machines.
- The three unused parts: nothing is repaired, so there is no failing test before the change; with it 17463 unit cases in 155 files, 479 integration cases in 42 files and 25 end to end cases in 5 files pass, and only three known speech cases are skipped.
- The greeting after a restore: without the repair 22 of 24 cases of the test file pass and exactly the two planned ones fail; with it all 242 cases of the 8 named files pass (242 unit), none skipped.
- Old agent cards: without the repair exactly the one planned unit case fails; with it, joined with main, 1,269 unit cases in 52 files, 109 integration cases in 13 files and 21 end-to-end cases in 8 files pass, none skipped.
- Names of projects: without the repair exactly the two planned unit cases fail; with it, joined with main, 751 unit cases in 35 files, 38 integration cases in 5 files and 4 end-to-end cases in 2 files pass, none skipped.

## 6b. Operator-surface quality

Other words in two greetings after a restore from GitHub, old agent cards leave a list, and the answer about projects names the topics. No new button.

## 6c. Delight the user

Four answers or warnings that were wrong or incomplete are right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A message that came with a move is closed once, when the new conversation starts.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all five runs completed; every point is answered in the member's record: one for the moved message, one for the three unused parts, with one point that is answered in its record, one for the greeting after a restore, with one possible point that is answered in its text, one for the old agent cards, with one possible point: it asked for evidence beyond unit tests; the refusal was seen nine times on a live server, and the same nine calls are repeated there after the installation, one for the names of projects, with four possible points, all answered in its record; none asked for a change of the program.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A moved message does not hold up the next ones

- **Harm:** a Codex conversation moved to another machine while Codex was answering. The old machine gave the answer. On the new machine that message still counted as "being answered", and every later message waited behind it. This happened in two of two test moves on 2026-12-25; in the one that was watched to its end the wait lasted 15 minutes. It can only happen where the Codex delivery reader is switched on, which today is no machine in daily use.
- **Smallest change:** one short function in the session manager. When the first message of the new conversation may go ahead, a moved message that was already typed on the old machine gets the end state "unknown" that it got after 15 minutes before. No existing setting removes the wait.
- **Left out on purpose:** the order of the steps in a move. Handing the messages over later would leave waiting messages behind when a move is broken off. A waiting message that is moved back before it was typed is refused by the store, as before this change.

### Summary of the change

After a move, a message that Codex had begun on the old machine held every later message on the new one for up to 15 minutes. It is closed as unknown when the new conversation starts, and the later ones go on. Tier 1, one runtime file.

### Decision-point inventory

`first message passes an older moved row` — invariant; basis: enumerable-domain; evidence: the row was imported by a move, was typed before the move, and has no Codex record on this machine. No judgment is involved.

### What happens in both cases

Before: after a move, a message that Codex had begun on the old machine held every later message for up to 15 minutes. After: it is closed as "unknown" when the new conversation starts, and the later messages go on. Whether Codex had it stays readable in the row, and the answer stays on the record of the machine that gave it.

### 1. Over-block

A moved message that was typed on the old machine is closed about 15 minutes earlier than before. It could not be answered on the new machine in any case, because a new Codex conversation starts there.

### 2. Under-block

A move while the old machine is still answering can cut that answer off, as before. The new session gets a text that tells it to check what was already done.

### 3. Level-of-abstraction fit

The place is the one point where the session manager already lets the first message of a new conversation pass older unanswered ones.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

Waiting messages are not touched and are typed in their order. A session that goes on with its own conversation is not touched. A closed message is never typed again and does not travel when the conversation moves back.

### 6. External surfaces

One line in the server log for each closed message. No route, setting or message to a person changes.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; one more line in the server log

### 7. Multi-machine posture

This is about moves between machines. The new machine closes its own copy of the row; the old machine's record is not changed. Both work with a machine that does not have this change yet.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, one possible violation.

- **Judgment Within Floors, the 15 minutes and the immediate end state.** The 15 minutes are not part of this change; they stand in the message store and stay as they are. The immediate end state is not a guess about whether the old machine is still alive: the new machine has started a Codex conversation in which this message was never typed, so no evidence about it can ever arrive there. A late answer is not refused. The old machine still gives it, and its own record then says "answered". The new machine's record says "unknown", as it did before after 15 minutes. No change was made for this finding.

### Conclusion

The later messages of a moved conversation no longer wait. The proof on real machines is two complete moves in the test setup before the Codex delivery trial.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing new. No registered class names this fault.

### Evidence pointers

tests/unit/moved-message-not-blocking.test.ts.

### Seen before

- **Searched:** the history of the session manager, the message store and the move, and the open pull requests.
- **Found:** the change that lets the first message of a new Codex conversation pass older unanswered ones.
- **Differs:** that one let the first message pass and left the older ones open, so the second message waited. This one closes those that came with a move.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

**Verdict:** PASS on the code, the tests and the red and green runs.

1. The first version ended such a message as "taken in, not answered". The reader found that rows in this state stay in the reader's list, which holds 20 rows for the whole machine and takes the oldest first, so twenty moves in a day could have crowded out new messages. Both kinds now end as "unknown" and leave the list at once; the row still tells whether Codex had the message.
2. An imported message cannot be typed here without a Codex record of its own, so a message in work on this machine is never closed. Waiting messages and sessions that go on with their own conversation are not touched.
3. The closed message is never typed again and does not travel back.
4. The first red run failed for a wrong reason, a wrong method name in the test, and is not counted. In the repeated run four of five cases failed, each for its planned reason.

Tier 1. One runtime file, src/core/SessionManager.ts. Test file: tests/unit/moved-message-not-blocking.test.ts.

- **Harm removed.** A Codex conversation moved to another machine while Codex was answering. The old machine gave the answer. On the new machine that message still counted as "being answered", and every later message waited behind it. This happened in two of two test moves on 2026-12-25; in the one that was watched to its end the wait lasted 15 minutes. It can only happen where the Codex delivery reader is switched on, which today is no machine in daily use.
- **Smallest change.** One short function in the session manager. When the first message of the new conversation may go ahead, a moved message that was already typed on the old machine gets the end state "unknown" that it got after 15 minutes before. No existing setting removes the wait.
- **Left out on purpose.** The order of the steps in a move. Handing the messages over later would leave waiting messages behind when a move is broken off. A waiting message that is moved back before it was typed is refused by the store, as before this change.
- **In both cases.** Before: after a move, a message that Codex had begun on the old machine held every later message for up to 15 minutes. After: it is closed as "unknown" when the new conversation starts, and the later messages go on. Whether Codex had it stays readable in the row, and the answer stays on the record of the machine that gave it.
- **Over-block.** A moved message that was typed on the old machine is closed about 15 minutes earlier than before. It could not be answered on the new machine in any case, because a new Codex conversation starts there.
- **Under-block.** A move while the old machine is still answering can cut that answer off, as before. The new session gets a text that tells it to check what was already done.
- **Layer and authority.** The place is the one point where the session manager already lets the first message of a new conversation pass older unanswered ones. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** Waiting messages are not touched and are typed in their order. A session that goes on with its own conversation is not touched. A closed message is never typed again and does not travel when the conversation moves back.
- **Multi-machine posture.** This is about moves between machines. The new machine closes its own copy of the row; the old machine's record is not changed. Both work with a machine that does not have this change yet.
- **External surfaces.** One line in the server log for each closed message. No route, setting or message to a person changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, one possible violation.

- **Judgment Within Floors, the 15 minutes and the immediate end state.** The 15 minutes are not part of this change; they stand in the message store and stay as they are. The immediate end state is not a guess about whether the old machine is still alive: the new machine has started a Codex conversation in which this message was never typed, so no evidence about it can ever arrive there. A late answer is not refused. The old machine still gives it, and its own record then says "answered". The new machine's record says "unknown", as it did before after 15 minutes. No change was made for this finding.

### Seen before

- **Searched:** the history of the session manager, the message store and the move, and the open pull requests.
- **Found:** the change that lets the first message of a new Codex conversation pass older unanswered ones.
- **Differs:** that one let the first message pass and left the older ones open, so the second message waited. This one closes those that came with a move.

## Member: Three parts that were never connected are removed

### Three questions

1. **Harm removed, and how often:** no failure is claimed. Three modules were written in May 2026 and never connected; no program file loads them. Every full run still compiles and tests them: 388 lines of program and 297 lines of tests that load nothing else. Three pages described them as parts of the system.
2. **Smallest change:** delete the three files and the three test files that load nothing else, and correct what names them. In the rest of the program only two comments change.
3. **Left out on purpose:** a cure for the short time in which an old session may still answer after its machine has returned. FencedOutbox was written against double replies, but it asks which machine leads, not which one owns the conversation, so connecting it would silence the wrong ones. Its owner decided to accept that short time for the present.

### What is known and what is inferred

- Known: the owner's wish behind these parts, moving a conversation between machines without a double answer or a gap, is served by `SessionDrainRunner` and, for a message that comes twice, by the message record. `TransferOrchestrator` and `SessionDrainRunner` were compared rule by rule. The marked move, the limited wait for the running answer and the claim as the last step are there. The removed part held the new machine back for one second so that both would not write at once. The living part closes the old session before the new machine takes over, and calls the move off if it cannot; the pause has nothing left to protect. One rule has no counterpart: the removed part stopped a move while a message was still being worked on. The living part waits for the running answer, and at the limit it closes the session and says so in the conversation. `tests/unit/SessionDrainRunner.test.ts` covers both. It can also hand open messages over and call the move off if the target refuses them (covered in the same file), but that step is switched off today.
- Known: the design texts of May stay as a record of their time and still name the three parts.

### What changes

- `src/core/MachineLoadBroker.ts`, `src/core/TransferOrchestrator.ts`, `src/messaging/FencedOutbox.ts` and their three test files: removed.
- `docs/standards-backreference-infrastructure-baseline.json`, `scripts/lint-standard-code-backreference.mjs`: the list of old files is one shorter, with its count and checksum.
- `src/core/MeshRpcClient.ts`, `src/core/RebalancePlanner.ts`: a comment no longer names a removed part.
- `tests/integration/machine-load-placement.test.ts`, `tests/integration/session-transfer-ownership.test.ts` (renamed): their three cases stay and use the machine choice and the ownership record directly.
- `tests/unit/seamlessness-fault-injection.test.ts`: four of five cases stay and use the message record directly. The fifth, a machine without the lead cannot send, tested only the removed part and goes.
- `site/src/content/docs/architecture/multi-machine-session-pool.md`, `site/src/content/docs/features/multi-machine.md`, `site/src/content/docs/reference/machine-operations.md`: describe what runs.
- `docs/specs/codex-session-lifecycle-reliability.md` and its overview: name the part that does the work, with the agreement of the plan's approver.

### 1. Over-block

None: nothing is refused.

### 2. Under-block

None: nothing is let through that was held before, because none of them ever ran.

### 3. Level-of-abstraction fit

At the source: the unused files themselves.

### 4. Signal vs authority compliance

No permission is touched. None of them ever decided anything in a running agent.

### 4b. Judgment-point check

No judgment is added or removed.

### 5. Interactions

Placement goes on using the load each machine measures. A move goes on through the transfer route and the drain on the old machine. Replies go out as before; a message that comes twice is recognized by the message record.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

The pages say what the program does, so nobody looks for a part that never ran.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: no unused part is compiled, tested or described as if it ran. Connecting them was the wider way and is out, because other parts already do two of the jobs and the third part would have asked the wrong question. Failure prevented: a reader or a later change that builds on a part that never ran. Guard: the type check, and the cases that cover living parts stay.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored and nothing differs by machine: every machine runs the same program without the three files.

### Team posture
Who may see: nobody sees anything different. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** open pull requests, every file that names the parts, the designs of May and the plan of December
- **Found:** one plan that wanted to connect one of them; its approver answered that it is no longer needed
- **Differs:** nothing else removes them.

### Constitution check

25 December 2026, 14:40 PT: one run on this text, completed, 112 standards, one point (Rule 70, Bug-Fix Evidence Bar): the paper accepts a time in which an old session may still answer while the change removes the check in FencedOutbox. Answer: no reply ever went through that check, so nothing that protected an agent is lost, and the short time is the same before and after this change. The check also asked which machine leads, not which one owns the conversation. The gap itself is decided by its owner, not by this removal. An earlier run at 14:18, when the change still held two parts, asked for a comparison of the transfer part with the living one; it was made and stands under the known points.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code, by reading. 2026-12-25.

## Member: A restore promises only what came back

- **Harm:** after a restore from GitHub the wizard looks whether three files are there. Then it says "restored with all its memories and identity intact". The copy on GitHub normally has no open promises, no settings, no sign-ins and no past conversations. Whoever believes the sentence may wipe the old machine and lose them. Found by reading on 25 December 2026. Nobody has reported it.
- **Smallest change:** both greetings name what came back, name what the copy usually leaves out, and say where to look for it.
- **Left out on purpose:** the steps of the restore, the check of the three files, the other ways to restore or to pair a machine, and what is backed up.

### Summary of the change

The two greetings and the principle under them in the restore part of the setup wizard text. Tier 1, the lightest of the review levels: words only, undone by a revert.

### Decision-point inventory

None. The text decides nothing about a restore.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The sentence is general. It does not look into the copy of this one agent.

### 3. Level-of-abstraction fit

Simplest sound route: the one text that the wizard follows in a restore.

### Framework generality

No difference: the setup wizard reads the same text for claude-code and Antigravity. The wizards for codex-cli and gemini-cli have their own words and do not change.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The package brings this text and the wizard reads it there, so no migration is needed: src/commands/setup.ts:478 and src/commands/setup-wizard/agy-driver.ts:44.

### 6. External surfaces

Two messages of the setup wizard: one in the terminal and one in the chat. No route, request format or stored data changes.

### 7. Multi-machine posture

No state. The words are about moving from one machine to another; nothing is copied or removed.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The agent says what was checked, and helps to find the rest. Read in the code on 25 December 2026: src/core/GitStateManager.ts (DEFAULT_GITIGNORE) and src/commands/init.ts:1260 leave out .instar/state/, config.json and secrets/. src/monitoring/CommitmentTracker.ts:689 keeps the promises in .instar/state/. src/core/FileClassifier.ts leaves out topic-memory.db. No real restore was made.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/setup-wizard-completeness.test.ts. Read in the code on 25 December 2026: src/core/GitStateManager.ts (DEFAULT_GITIGNORE) and src/commands/init.ts:1260 leave out .instar/state/, config.json and secrets/. src/monitoring/CommitmentTracker.ts:689 keeps the promises in .instar/state/. src/core/FileClassifier.ts leaves out topic-memory.db. No real restore was made.

### Seen before

- **Searched:** the text of the wizard, the ignore lists, the code that syncs, the tests, open pull requests and waiting changes.
- **Found:** the ignore list leaves out the state folder, the settings and the secrets; the sync leaves out the database with past conversations.
- **Differs:** only the words change. What a backup holds is not touched.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Does the greeting still judge by three files?** Yes, and it now claims only what those files show: identity and memory notes. It does not say that the promises or conversations are missing in this copy. It says that such a copy "usually" leaves them out, and tells the person where to look. Looking into each store of the copy would be a larger change, and would still not show what the old machine had.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the text at a61c5691 and compared it with both ignore lists. Claude Builder One wrote the text, the tests and this record.

**Verdict:** PASS on the code

1. Both ignore lists leave out the state folder, config.json, the secrets and memory.db. The sync leaves out topic-memory.db and the messages. Identity and memory notes are not left out. "Usually" covers what a person tracked by hand.
2. No other file of the package holds the old words.
3. A real harm is named: whoever believes "all" may wipe the old machine. "Keep both" costs nothing.
4. The new cases read the quoted lines that the person sees, and one holds them against the real ignore list.

Tier 1. Runtime file: .claude/skills/setup-wizard/SKILL.md. Test file: tests/unit/setup-wizard-completeness.test.ts.

- **Harm removed.** After a restore from GitHub the wizard looks whether three files are there. Then it says "restored with all its memories and identity intact". The copy on GitHub normally has no open promises, no settings, no sign-ins and no past conversations. Whoever believes the sentence may wipe the old machine and lose them. Found by reading on 25 December 2026. Nobody has reported it.
- **Smallest change.** Both greetings name what came back, name what the copy usually leaves out, and say where to look for it.
- **Left out on purpose.** The steps of the restore, the check of the three files, the other ways to restore or to pair a machine, and what is backed up.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: if a person has changed what their copy holds, the sentence can name something that is there after all; it says "usually" for that reason.
- **Failure.** If one of the three files is missing, the wizard says so and offers a fresh start, as before.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The words are about moving from one machine to another; nothing is copied or removed.
- **External surfaces.** Two messages of the setup wizard: one in the terminal and one in the chat. No route, request format or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the text of the wizard, the ignore lists, the code that syncs, the tests, open pull requests and waiting changes.
- **Found:** the ignore list leaves out the state folder, the settings and the secrets; the sync leaves out the database with past conversations.
- **Differs:** only the words change. What a backup holds is not touched.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Does the greeting still judge by three files?** Yes, and it now claims only what those files show: identity and memory notes. It does not say that the promises or conversations are missing in this copy. It says that such a copy "usually" leaves them out, and tells the person where to look. Looking into each store of the copy would be a larger change, and would still not show what the old machine had.

### Framework generality

No difference: the setup wizard reads the same text for claude-code and Antigravity. The wizards for codex-cli and gemini-cli have their own words and do not change.

## Member: A never-started agent card can be put away

### Summary of the change

Harm. An old card that the agent opened for its own work and never started cannot be ended by anybody when it was opened with a recommendation: it reads needs-approval, and the withdraw call takes only not-started. Nine such calls were refused on December 25, each for a card whose owner had already called it done or not wanted.
Smallest change. The withdraw call also takes such a card when nothing ever happened on it: no act of a person, no hand-over, no evidence, no claim. The card is kept and one call puts it back.
Left out. Cards with a start on record, any closing by the server itself, and a new status, route or setting.

### Decision-point inventory

No new decision. One fixed check gets wider: which of its own inward cards the agent may take back. No model call.

### 1. Over-block

Less than before. A never-started card is no longer refused because of the word its status shows.

### 1b. Simplest robust route

Widen the one condition. Keep.
Allow needs-approval without looking at startedAt. Cut: a card can read needs-approval after it was handed to a session, and that work would lose its card.
Give these cards the status not-started. Cut: every page and count that shows the status would change.
Let the server close them by itself. Cut: they name no promise, so only their owner knows whether they are done.

### 2. Under-block

The agent can now take back a card for which an approval was once meant. It is only its own inward card, nobody was asked by name, and no person ever touched it. The reason stays in the history. That includes a question of its own that still waits for the approval of the owner, as was already so for cards that go outside; the owner finds it in the archive.

### 3. Level-of-abstraction fit

startedAt already exists and is what the page shows as started. The call uses the same answer.

### Framework generality

The change is framework-agnostic. It launches and addresses no session.

### 4. Signal and authority

Taking a card back gives no permission and approves nothing. An act of a person always wins, before or after it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment by a model.

### 5. Interactions

The sweep that archives cards with a finished promise still takes only cards that read not-started. The check runs again inside the write, so a hand-over or a tap that lands first keeps the card.

### 6. External surfaces

The withdraw call answers 200 where it answered 409. No page or route changes its shape.

### 7. Multi-machine posture

The rule that every machine reads by already accepts this record, so a machine on the build before this one shows the same card as archived. Nothing is written until the other machines have reported that they read an agent archive, as before.

### 8. Rollback cost

Revert the commit. Cards already taken back stay archived and can be put back with the existing call. No stored data changes.

### Installed agents

The change is in the server program and works after the next update. The guide for the agents already says that their own inward card can be withdrawn while it never started; now that is true for these cards too.

### Conclusion

Tier 1. One condition in one call, reversible with one revert.

### Class-Closure Declaration

No agent-authored-artifact defect and no self-triggered action: the call runs once, when an agent makes it, and the new cases in tests/unit/work-card-agent-withdraw.test.ts hold both sides of the condition.

### Evidence pointers

tests/unit/work-card-agent-withdraw.test.ts: one case takes such a card back and restores it; one case keeps the refusal after a hand-over, after evidence, after an act of a person and for a phone-only card. The existing case not-agent-opened holds the cards of a person.
On the old code exactly one case fails, the first.
Older case changed on purpose: it expected the refusal for a never-started card that reads needs-approval.

### Seen before

- **Searched:** the withdraw call, the archive rule, the status rule, their tests, and open and recent changes on these files.
- **Found:** #5217 let the agent take back its own inward card while it reads not-started.
- **Differs:** that change named the state by its status word. A card opened with a recommendation shows another word for the same state.

### Constitution check

The change serves the standard Close the Loop: a card whose work is over must be able to reach a recorded end.
One run on this record on December 25, completed, 112 rules, one possible violation. No code was changed.

- **Bug-fix evidence bar.** Named because the evidence here is unit tests. The fault itself was seen on the live server: nine calls, nine answers 409 not-withdrawable. The new case follows the same path in the service that gave that answer. The same nine calls are repeated on the live server after the installation.

### Second-pass review

**Reviewer:** No Security Stalls (echo-no-security-stalls), who did not write the change

**Verdict:** PASS on the code, by reading (331f7d0f). No Security Stalls, a session that did not write the change, read the code at 4cb9cf89. The reviewer confirmed that the check runs again at the moment of writing, that the rule shared by all machines is unchanged, and that the hand-over part is needed. No type check or test by the reviewer.

## Member: Projects are listed under the names of their topics

### Summary of the change

Harm. The owner of an agent asked which projects there are and got a list under internal names. Seen once, on December 25.
Smallest change. The guide row for project questions, in its short and its full form, says that each project is listed under the exact name of its Telegram topic, with emoji and link, and that the project records give only the status. A project without a topic is listed as having none.
Left out. A check on outgoing messages, a new route, and new names for the project records.

### Decision-point inventory

No decision in the program. The guide names a different source for the names. The agent still decides what is a project; most topics are not.

### 1. Over-block

Nothing is blocked.

### 1b. Simplest robust route

Change the row that already answers this question. Keep.
A gate that compares outgoing lists with the topics. Cut: the harm was seen once, and the agent did not know the right source.
Rename the project records after the topics. Cut: other code and links use those names.
A sentence in the personal notes of one agent. Cut: every other agent would make the same mistake.

### 2. Under-block

A guide row is a rule in words, not a lock: an agent can still answer from memory, as with every row of the table. The route gives every topic, so the row says that not every topic belongs in the list.

### 3. Level-of-abstraction fit

The lookup table exists to name the right source for a question. This is such a question.

### Framework generality

The guide is the same for every framework. An agent without Telegram uses the names of its conversations.

### 4. Signal and authority

No authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment by a model.

### 5. Interactions

The route for the topics exists and is read only. It holds no link, so the row says how a link is built. The core guide grows by about 150 characters; the row stays under the limit of 400 for one row, and tests/unit/claude-md-core-headroom.test.ts holds the limits.

### 6. External surfaces

What the owner reads after asking for the projects. The access of other people does not change.

### 7. Multi-machine posture

scope=pool asks all machines of the agent, so topics that another machine serves are in the list.

### 8. Rollback cost

Revert the commit. The next update writes the older row again. No stored data.

### Installed agents

The update writes the core guide and the reference files anew from the template, so no step of its own is needed; a new test shows it on a guide with the older row. Agents that chose the layout "full" keep the older row until their guide is renewed.

### Conclusion

Tier 1. One row in two forms, reversible with one revert.

### Class-Closure Declaration

No self-triggered action and no agent-authored artifact that the program runs. The new cases hold the wording of both forms.

### Evidence pointers

tests/unit/initiative-discoverability.test.ts: both forms name the topics before the records, and the full one says that not every topic is listed and how a link is built. tests/unit/migrate-initiative-registry-row.test.ts: an installed guide with the older row gets the new one.
On the old code exactly these two cases fail.

### Seen before

- **Searched:** the lookup table, the migrator, their tests, open and recent changes on the guide.
- **Found:** the row was added so that the agent answers from the project records and not from memory. The migrator says that a topic number is routing data and never a name.
- **Differs:** the records are right for the status but carry names that only the agents know.

### Constitution check

The change serves the standard Registry First: the guide must name the source that really answers the question.
One run on this record on December 25, completed, 112 rules, four possible violations. The wording was corrected after the reading by Ladder Operations; none of the four asked for a change of the program.

- **Migration parity.** Agents that chose the layout "full" keep the older row. That layout is a choice of the owner against the rewriting of the guide, and the older row still names a true source.
- **Judgment within floors.** The limit of 400 characters for one row is older than this change and protects the size of the guide that every session loads. Nothing had to be left out because of it.
- **Attributed statements.** The record says what was sent and that it was seen once. It quotes nobody.
- **Serving a team.** The row is about the answer to the owner. What another person may see is decided by the access rules, which do not change.

### Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations), who did not write the change

**Verdict:** PASS on the code, by reading (c89cc736). Ladder Operations, a session that did not write the change, read the code at 7169ad11. The first reading (4bdda9a2) found two faults in the wording: the route gives every topic and not only projects, and it holds no link. Both are corrected. No type check or test by the reviewer.
