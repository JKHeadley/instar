# Side-Effects Review — Group: interrupted work is told once, and two small corrections

**Version / slug:** `group-interrupted-work-is-told-once`

**Change class:** correction — corrects: observed: between 4 and 26 December 2026 one server put 443 notices about closed sessions in line and sent none, also not the three about work that was interrupted with no restart in line; on 26 December 2026 the test expected exactly 15 tools and the server offers 21; on 26 December 2026 a machine with app conversations switched off and none kept was counted as one that did not answer — surface: one message in the conversation whose work was stopped before it was finished and a test that developers start by hand and the line under the list of conversations of an agent with several machines

1. **Harm, one per member:** (1) A notice for interrupted work was prepared, but at the next start another part of the server took it for an old message and closed it unsent. In 23 days three pieces of work ended that way with no restart in line, and nobody was told. (2) A test that developers start by hand asked for exactly 15 tools, while the server has 21 since pairing was added. It reported a fault that is none and did not ask for the six pairing tools. (3) A machine on which app conversations are switched off, and which never kept any, made the list say at every visit that this machine did not answer. Nothing was missing, so the line warned of nothing and a real gap looked the same. A machine that refused the question and one that is asleep were recorded with one and the same reason.
2. **Smallest change:** (1) The notifier decides at the closing which one is worth a message, the start-up import leaves these rows to the part that sends them, and right before sending it looks again whether the conversation runs once more or has moved. (2) One list of the 21 names, asked for in a loop; the number is taken from the list. One line of text stands beside an older bundle in the same package. (3) One more field in one existing answer, read in one place, and exact reasons for a failed read. One source file.
3. **Left out:** (1) Old notices, which stay unsent; a restart that is in line and is cancelled later; a session that ends by its own error. (2) The server, its tools, every other step of this test and the way it is started. (3) The words on the page, the connection between machines, and the list itself: nothing is fetched that was not fetched before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Every other closing of a session stays quiet | group-interrupted-work-is-told-once.md | upgrades/side-effects/interrupted-work-is-told-once.eli16.md |
| The server and its tools stay as they are | group-interrupted-work-is-told-once.md | upgrades/side-effects/interrupted-work-is-told-once.eli16.md |
| A machine that cannot prove it keeps none stays in the line | group-interrupted-work-is-told-once.md | upgrades/side-effects/interrupted-work-is-told-once.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is one small correction, and they are independent. One test run serves them. Each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A closing whose work was not recognised as interrupted stays quiet; it is in the log. The hand-started test also asks for the six pairing tools by name, on purpose. A machine that once kept conversations and has them switched off stays named as missing, on purpose.
2. **Under-block:** A restart that is in line at the closing and is cancelled later is not told. A machine with an older version cannot say that it keeps none and stays named until it is updated.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The start-up import still takes every other older row; the restart queue is only read. Unreadable facts lead to the notice, never to silence. No automatic run starts the changed test. The conversation list reads one more field from the answer of another machine.
6. **External surfaces:** at most three messages in ten minutes, else one; no session names and no reason codes in them; A machine that keeps no conversations says so to the other machines of the same agent, over the connection they already use..
7. **Multi-machine posture:** the machine that closed the session tells it, once, and only if no other machine has the conversation by then. The conversation list asks each machine as before; a machine that keeps none now says so itself, and one with an older version stays in the line. The second change is a test started by hand.
8. **Rollback cost:** revert the commit, or one member's files. No stored form changes; the older version sends or closes the waiting notices by its own rules.

## Framework generality

The closing of a session is handled by the server and is the same for claude-code, codex-cli and gemini-cli. The other two changes do not depend on the program that runs in a session.

## Self-action

unbounded-self-action: no job is added. The one timer of the notifier existed before; its window is ten minutes instead of one.

## Tests

- The interrupted work: without the change 37 of 41 cases of the changed test files pass and exactly the four planned ones fail; with it, joined with main, 230 unit, 35 integration and 47 end-to-end cases of 20 files pass, none pending.
- The hand-started test: no automatic run covers it, so no failing row exists; joined with main all 17936 cases of the 126 named files pass (17738 unit, 173 integration, 25 end to end), and 3 more are switched off in main itself.
- The conversation list: without the repair 42 of 45 cases of the three test files pass and exactly three fail; with it, joined with main, all 798 cases of the 37 named files pass (462 unit, 327 integration, 9 end to end), none skipped.

## 6b. Operator-surface quality

One new message in the conversation it concerns, and one new line in the notification settings that switches it off. One warning under the conversation list goes where nothing is missing. No new button and no page.

## 6c. Delight the user

What was left undone is told, and a machine is named as missing only when something can be missing.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The window of the existing notifier is ten minutes instead of one.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 December 2026 (one run each), every run completed; every point is answered in the member's record: eleven points for the interrupted work, one of them a real mistake that is corrected and has a test, the others answered in the text, one possible point for the hand-started test, answered in the text, two points for the conversation list, both answered in the text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: You are told when work was interrupted and stays undone

Tier 1. Main files: src/monitoring/ReapNotifier.ts (rewritten, much shorter), ReapNoticeDrain.ts, OriginStoreBackend.ts, the notification categories and gate, the wiring in src/commands/server.ts, defaults and types, agent text, site page, the spec with its overview, tests.

- **Harm removed.** 443 notices prepared in 23 days, none sent; 3 about interrupted work with no restart in line, so a person was not told. The other 440 stood as false "outcome unknown" sends.
- **Smallest change.** The decision is made before anything is put in line; the import leaves the `reap-notify:` rows to their one owner, as the ordinary retry already does.
- **Left out on purpose.** Late sending of old rows; a restart cancelled later; sessions that exit by their own error.

### Review

- **Over-block.** A closing whose work was not recognised as interrupted stays quiet. That judgement is made at the kill by the existing evidence, and it is in the log.
- **Under-block.** A restart that is in line at the closing and cancelled later is not told.
- **False notice.** A conversation closed in the middle of a task because another machine takes it over, or one that runs again before the notice goes out, is left out when the window ends and again right before sending. Limits: the one message about several is not asked about again after it was written; and the owner of a conversation is only known some seconds after the server has started, so a notice sent right at the start does not see a move.
- **Failed reads.** An unreadable restart queue, run state, owner or quiet-hours clock leads to the notice, never to silence.
- **Level of abstraction.** The rule sits in the one listener on closings, so it holds whether Quiet by Default acts, only watches or is off.
- **Signal and authority.** See docs/signal-vs-authority.md. Nothing is blocked; the notifier decides about its own message. The owner's choice in the notification settings stands above it.
- **Quiet by Default.** One new category, `interrupted-work`, delivered by default and not moved to another conversation. "Session housekeeping" stays quiet. Its reviewed baseline names the new entries with their reasons.
- **Interactions.** The import still takes every other older row. The ordinary retry never claimed this lane. The restart queue is only read.
- **Work without a conversation.** Reported as a degradation, which agents read, and in the log; a person could not tell which work is meant. None in the observed 23 days.
- **What "carry on" promises.** A message in the conversation brings it back with its history. The text promises no more than that.
- **Slack.** Told through the existing gateway, whose own admission rules stay as they are.
- **Planned stop.** The open window is written into the outbox before the server exits; the next start sends it.
- **Crash in the window.** Notices of the last ten minutes at most are lost; before, they were lost always. The closing itself is in the log at once.
- **External surfaces.** At most three messages in ten minutes, else one. Text without session names or reason codes. A server without Telegram uses the existing fallback.
- **Multi-machine posture.** Machine-local by design: the machine that closed the session tells it, once, and only if no other machine owns the conversation by then.
- **Update.** Rows from before the update are closed unsent by the drain. Leftover settings do nothing. The agents' reference text is rewritten with every update.
- **Rollback.** Revert the commit. No stored form changes; the older version sends or closes the rows by its own rules.

### Seen before

- **Searched:** the notifier, its drain and spec, the import of older rows, the ordinary retry's selection, the notification gate and its baseline.
- **Found:** the ordinary retry excludes this lane by design; the import was added later without the same exclusion.
- **Differs:** repairing the delivery alone would have sent every closing, so rule and delivery change together.

### Constitution check

One run on the first text. It found one real mistake, now corrected, and one correct point about the papers.

- **Verify the State, Not Its Symbol (restart).** Right. The restart queue was asked at the end of the window; a session that had already been started again would have been called "does not start again". It is now asked at the closing, after the queue has decided. A test covers it.
- **A Document Reads as Its First Version.** Right. The spec and its overview are rewritten in place instead of carrying a note on top.
- **Bounded Blast Radius.** Right in principle. The window now keeps one reason per conversation, not every event.
- **A Directive Holds Until Superseded or Done.** The first directive asked for a notice at every closing. A later one asks to send very little and keep the rest in the log; the spec now names both.
- **Verify the State (scheduled job).** Decided by the rule: what jobs report is quiet by default, and the job's own record holds its failure.
- **Judgment Within Floors; Bounded Notification Surface.** Three and ten minutes are the rule given for this change. Further windows bring further messages only for further interrupted work.
- **Nothing that mattered is silently lost.** A crash inside the ten minutes loses the message, not the record. Accepted: before, every message was lost.
- **Exact Match (old rows).** Old rows stay unsent by the rule: a message about work of days ago would mislead. Their closings are in the log.
- **Least revelation.** Only the main conversation of the same agent names other conversations, as the earlier index did.
- **Ownership-Gated Side Effects.** The closing happened on this machine and is told once by it.
- **The Agent Carries the Loop.** Work with evidence for a restart is started again by the restart queue. The notice is for the rest.

### Framework generality

The closing of a session is handled by the server and is the same for every engine of a session (claude-code, codex-cli, gemini-cli).

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: A hand-started test knows all messaging tools again

- **Harm:** a test that developers start by hand asked for exactly 15 tools, while the server has 21 since pairing was added. It reported a fault that is none, and it did not ask for the six pairing tools at all.
- **Smallest change:** one list of the 21 names, asked for in a loop, in place of fifteen single lines and a number written by hand. The number is taken from the list. One line of text is added beside an older bundle in the same package: it says what the bundle offers and what could not be found out about it.
- **Left out on purpose:** the server, its tools, every other step of this test and the way it is started.

### Summary of the change

One check of a hand-started test is completed. Tier 1.

### Decision-point inventory

None. No decision is added, moved or removed.

### 1. Over-block

Nothing in the product is blocked. The hand-started test itself is stricter on purpose: it now also asks for the six pairing tools by name, so a list with another tool in their place is refused.

### 2. Under-block

None. Every name asked for before is still asked for, and the number too.

### 3. Level-of-abstraction fit

Simplest sound route: the test itself, where the outdated number stands.

### Framework generality

No difference between frameworks beyond what is named above.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

None. No other file uses the test, and no automatic run starts it.

### 6. External surfaces

None. The file is not part of what is shipped.

### 7. Multi-machine posture

Nothing is stored, sent or replicated in a new way. Each machine runs the same code as before. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.

### 8. Rollback cost

Revert the change. Nothing stored has to be repaired.

### Conclusion

The test tells the truth about the tools again. With the 21 tools of the server the old check gave one false fault, "Exactly 15 tools (got 21)", and the new one none. The new check refused all 65 wrong lists it was given, among them 42 with the right number but a wrong name.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, loop or automatic action is added.

### Evidence pointers

packages/threadline-mcp/test-relational.mjs. With the 21 tools of the server the old check gave one false fault, "Exactly 15 tools (got 21)", and the new one none. The new check refused all 65 wrong lists it was given, among them 42 with the right number but a wrong name.

### Seen before

- **Searched:** the tools the server registers, the test, and where the test is started.
- **Found:** 21 tools, name by name as in the new list. No automatic run starts this file.
- **Extend:** the existing check is kept and completed.

### Constitution check

One completed run on 26 December 2026, 113 standards, one possible point (side effects), answered in the record; the code stays.

- **The test does get stricter.** True. The record said that no check is tightened. It now says that the test also asks for the six pairing tools by name, on purpose.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole difference on 26 December 2026.

**Verdict:** PASS on the code

1. The list was compared with the server of the same head: six pairing tools and fifteen others, 21, the same name by name.
2. The check is not weaker. Every name is still asked for, and the number too.
3. Only the test changes, nothing that is shipped.
4. Asked for by the reader and written here: the file is started by hand and runs in no automatic lane, and part of it speaks with the live relay. The proof is a comparison, not a whole run.

Tier 1. Runtime file: none; packages/threadline-mcp/test-relational.mjs, a test started by hand, and a note, packages/threadline-mcp/.smithery/shttp/README.md. Test file: packages/threadline-mcp/test-relational.mjs.

- **Harm removed.** A test that developers start by hand asked for exactly 15 tools, while the server has 21 since pairing was added. It reported a fault that is none, and it did not ask for the six pairing tools at all.
- **Smallest change.** One list of the 21 names, asked for in a loop, in place of fifteen single lines and a number written by hand. The number is taken from the list. One line of text is added beside an older bundle in the same package: it says what the bundle offers and what could not be found out about it.
- **Left out on purpose.** The server, its tools, every other step of this test and the way it is started.
- **Over-block and under-block.** Over-block: nothing in the product is blocked. The hand-started test itself is stricter on purpose: it now also asks for the six pairing tools by name, so a list with another tool in their place is refused. Under-block: none, every name asked for before is still asked for.
- **Failure.** The test reports a missing or an unexpected tool, as before.
- **Does the server wait?** None. No new work at run time.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing is stored, sent or replicated in a new way. Each machine runs the same code as before. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.
- **External surfaces.** None. The file is not part of what is shipped.
- **Rollback.** Revert the change. Nothing stored has to be repaired.
- LIVE: on with the installation; no setting.

### Seen before

- **Searched:** the tools the server registers, the test, and where the test is started.
- **Found:** 21 tools, name by name as in the new list. No automatic run starts this file.
- **Extend:** the existing check is kept and completed.

### Constitution check

One completed run on 26 December 2026, 113 standards, one possible point (side effects), answered in the record; the code stays.

- **The test does get stricter.** True. The record said that no check is tightened. It now says that the test also asks for the six pairing tools by name, on purpose.

### Framework generality

No difference between frameworks beyond what is named above.

## Member: A machine that keeps no conversations is no longer named as missing

- **Harm:** a machine on which app conversations are switched off, and which never kept any, makes the list say "Not shown: conversations on … (that machine did not answer)" at every visit. Nothing is missing, so the line warns of nothing, and a real gap looks the same. Shown by a test on the old code on 26 December 2026. A second point: a machine that refused the signed question and a machine that is asleep were reported with one and the same reason.
- **Smallest change:** one more field in one existing answer, read in one place, and exact reasons for a failed read. One source file.
- **Left out on purpose:** the words on the page, the connection between machines, and the list itself: nothing is fetched that was not fetched before.

### Summary of the change

mobileConversationRoutes.ts: the answer "app conversations are off" carries emptyLocalList when the machine has no service, no platform, and no trace of an earlier store in its folder. The machine that asks counts such an answer as complete. A failed read now has the reason read-refused, signed-read-failed, invalid-response, deadline or unreachable.

### Decision-point inventory

May this machine say that it has nothing: only with app conversations off, no platform configured, and a readable folder without a trace. Does an answer count: only the exact error with the exact proof.

### 1. Over-block

A machine that once kept conversations and has them switched off now stays named as missing. That is wanted: the old ones are not shown.

### 2. Under-block

If traces of old conversations lay under a name the check does not know, the machine would count as empty. The list has three sources: the app, Telegram and Slack. The check looks for the names under which these three keep their conversations, also as copies with an ending; it does not know other names.

### 3. Level-of-abstraction fit

Simplest sound route: the existing answer and the existing reading of answers from other machines.

### Framework generality

The list of conversations asks every machine of the agent. A machine that has nothing to list is counted as an answer, not as a gap.

### 4. Signal and authority

A signal, no authority: the answer tells what is there. It allows nothing and blocks nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The search over conversations uses the same reading of failures and keeps its gap for a machine that is off. The app reads the same answer and needs no change.

### 6. External surfaces

The line under the conversation list appears less often. Its words are the same.

### 7. Multi-machine posture

The question goes to each machine as before. A machine says "nothing here" only about itself, only when app conversations are off, no platform is set up, and its folder holds no trace of earlier conversations.

### 8. Rollback cost

Reverting the commit brings the extra line back. No stored data is touched.

### Conclusion

A machine that proves it keeps no conversations is no longer named as a gap. Every other unanswered machine still is. After the installation the list of an agent with several machines is opened once: no machine is named that answers with the proof of an empty list.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored and nothing repeats.

### Evidence pointers

tests/e2e/mobile-native-conversations-alive.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/integration/conversation-search.test.ts, tests/unit/conversation-list-telegram-partial.test.ts. After the installation the list of an agent with several machines is opened once: no machine is named that answers with the proof of an empty list.

### Seen before

- **Limit:** a machine with an older version does not send the proof. It stays in the list of missing machines until it is updated.
- **Limit:** the new reasons are in the answer of the server. The page still shows its one sentence for all of them.
- **Limit:** the change does not reach a machine that is asleep; it stays named as missing, which is right.

### Constitution check

The check was completed on this record on 26 December 2026, in one run against 113 standards. The run named two points; both are answered here.

- **Is an empty folder a proof?** The list has three sources: the app, Telegram and Slack. A machine says "nothing here" only when none of the three is set up, app conversations are off, and its folder can be read and holds none of the names under which these three keep their conversations. An unreadable folder, a missing setting or one such name gives no proof, and the machine stays named. The check cannot know a store under a new name; whoever adds a source of conversations adds its name here, and this limit stands in the text.
- **"Every named gap is real" was too much.** The sentence is gone. A machine that sleeps or has an older version stays named, although it may keep nothing. The change takes away only the machine that answers and proves that it has nothing.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 26 December 2026, head 6c856da785787e7854a009f715238946cc0c9f03

- Four versions were read. The first accepted any "off" as empty; now only the exact answer with a proof of the machine itself counts.
- An old store, an unreadable folder and an ordinary error 503 each keep the machine in the list of gaps.
- The author is the session that builds the dashboard; these papers were written by another session, which read the whole difference.

Tier 1. Runtime file: src/server/mobileConversationRoutes.ts. Test file: tests/e2e/mobile-native-conversations-alive.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/integration/conversation-search.test.ts, tests/unit/conversation-list-telegram-partial.test.ts.

- **Harm removed.** A machine on which app conversations are switched off, and which never kept any, makes the list say "Not shown: conversations on … (that machine did not answer)" at every visit. Nothing is missing, so the line warns of nothing, and a real gap looks the same. Shown by a test on the old code on 26 December 2026. A second point: a machine that refused the signed question and a machine that is asleep were reported with one and the same reason.
- **Smallest change.** One more field in one existing answer, read in one place, and exact reasons for a failed read. One source file.
- **Left out on purpose.** The words on the page, the connection between machines, and the list itself: nothing is fetched that was not fetched before.
- **Over-block and under-block.** Over-block and under-block: when a machine counts as answered.
- **Failure.** If the folder cannot be read, the proof is not sent and the machine stays named. If the answer cannot be read or is too large, the machine stays named with that reason.
- **Does the server wait?** No wait is added. The answer of a machine is read as before, within the same time limit.
- **Layer and authority.** A signal, no authority: the answer tells what is there. It allows nothing and blocks nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The question goes to each machine as before. A machine says "nothing here" only about itself, only when app conversations are off, no platform is set up, and its folder holds no trace of earlier conversations.
- **External surfaces.** The line under the conversation list appears less often. Its words are the same.
- **Rollback.** Reverting the commit brings the extra line back. No stored data is touched.
- LIVE: on with the installation

### Seen before

- **Limit:** a machine with an older version does not send the proof. It stays in the list of missing machines until it is updated.
- **Limit:** the new reasons are in the answer of the server. The page still shows its one sentence for all of them.
- **Limit:** the change does not reach a machine that is asleep; it stays named as missing, which is right.

### Constitution check

The check was completed on this record on 26 December 2026, in one run against 113 standards. The run named two points; both are answered here.

- **Is an empty folder a proof?** The list has three sources: the app, Telegram and Slack. A machine says "nothing here" only when none of the three is set up, app conversations are off, and its folder can be read and holds none of the names under which these three keep their conversations. An unreadable folder, a missing setting or one such name gives no proof, and the machine stays named. The check cannot know a store under a new name; whoever adds a source of conversations adds its name here, and this limit stands in the text.
- **"Every named gap is real" was too much.** The sentence is gone. A machine that sleeps or has an older version stays named, although it may keep nothing. The change takes away only the machine that answers and proves that it has nothing.

### Framework generality

The list of conversations asks every machine of the agent. A machine that has nothing to list is counted as an answer, not as a gap.
