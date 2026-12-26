# Side-Effects Review — Group: a session starts with your newest wish first, and an idle project keeps its wake when its assessment has stopped

**Version / slug:** `group-newest-wish-first-and-idle-project-woken`

**Change class:** correction — corrects: observed: on 26 December 2026 the correction loop kept no wish at its first mention, however plainly it was meant to last, and an old wish seen twice stood above every new one at session start; on 25 December 2026 the same silent project was put to the real answer of the program twice, with made-up data; with Project Momentum off it got one wake, with it on and the assessment frozen it got none — surface: POST /corrections/analyze and GET /preferences/session-context and the wake request of the idle check for a project

1. **Harm, one per member:** (1) A wish that is meant to last is kept only after three or four mentions, on two days and in two sessions, so the person has to say it again and again. At session start an old wish that was seen more often stood above every new one, so a full start text would lose the newest wish first. Read in the code and confirmed by a trial on 26 December 2026; the start text was not full on that day. (2) A project session goes quiet with work left, and an outside check asks the server for a wake. The server decided only by the last assessment. If the assessing part had stopped after a good look, the server refused for good and the project stayed silent. Compared on 25 December 2026 with made-up data: one wake with Project Momentum off, none with it on.
2. **Smallest change:** (1) The newest wish stands first at session start. Behind a switch that is off, two models can agree that a wish is meant to last, and then one mention is enough. Every doubt keeps the rule of repeats. (2) The request can say that it is a fresh look at an idle session. The server then checks its own records: if nobody is looking any more and a step is left that no wait holds, it delivers one wake itself. The word of the caller alone changes nothing.
3. **Left out:** (1) The rule of repeats itself, every fault of the tool, and wishes with an end: the end is recorded, but nothing is ended by itself. Two opposite sentences can still share one entry, as before; the owner of the switch solves this before it is turned on. (2) The assessing part itself, the ordinary wake pass, and the outside check, which its owner changes separately. A check without the new field is answered as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A session starts with the newest wish first; behind a switch that is off, a lasting wish is kept when it is said once | group-newest-wish-first-and-idle-project-woken.md | upgrades/side-effects/newest-wish-first-and-idle-project-woken.eli16.md |
| A project session that went quiet gets one wake although the part that assesses projects has stopped | group-newest-wish-first-and-idle-project-woken.md | upgrades/side-effects/newest-wish-first-and-idle-project-woken.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was read in the code and shown in a trial with made-up data, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** The first mention of a wish is behind `monitoring.correctionLearning.firstMention`, which is off at first and works at once in both directions. The rest needs none; a revert removes it.

## Side-effects questions

1. **Over-block:** A lasting wish with words that look like an end, for example until in another meaning, waits for repeats as before. A frozen project is still refused until its look is 12 minutes overdue or the sign of life is 30 minutes old; until then the ordinary wake can still go out.
2. **Under-block:** A wish that both models take for lasting although it was meant once becomes one advisory line and can be removed. A send that went out but was answered as failed leads to one more message at the next look, as before. After the computer slept, or above 50 due projects, an idle project can get one wake too early.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The rule of repeats, the grouping of reworded repeats and the weekly job stay as they are; a wish that loosens a rule never takes the short way. The attempt is written down before the send, so a lost answer or a restart cannot send it twice. The ordinary wake sends only on an assessment of at most 15 minutes, this one only on an older one.
6. **External surfaces:** the start text of a session, in its order and one sentence of its first line, and with the switch on one more question to a model for each wish that is called lasting; the answer to the wake request, which can now say that the wake was delivered, and the ordinary wake text in a quiet project session.
7. **Multi-machine posture:** each computer judges only the messages it received itself, and the two answers stay in its own ledger; the stored wish travels like any other. Only the computer that runs the session answers with a wake, and at the send the current owner is read again.
8. **Rollback cost:** revert the commit, or one member's files. The switch works at once in both directions. The ledger of wishes has one more optional column, which an older version ignores; one line is added to the instructions of an existing agent at its update.

## Framework generality

A wish is stored and shown in the same way for claude-code, codex-cli and gemini-cli. The second answer about a wish counts only from the model it was measured on, whatever program is the default; without it the rule of repeats stays. The wake goes through the existing route, which already treats each program in its own way.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The wish: with the repair all 2,699 cases of the 170 named files pass on a second machine, joined with main, none skipped. Without the repair exactly 35 of 97 cases in the five test files fail.
- The wake: with the repair all 500 cases of the 26 named files pass on a second machine, joined with main; 6 more are switched off in main itself and 4 new ones of the same kind need the outside check. Without the repair exactly 35 of 62 cases fail. With the changed outside check itself all 113 cases of the replay pass.

## 6b. Operator-surface quality

No new button and no new page. New is one sentence in the first line of the list of learned wishes.

## 6c. Delight the user

A new wish is not lost behind old ones, and a quiet project is not left alone because the part that watches it has stopped.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. A wish is asked about once, with no second try, and only with the switch on. The wake is one for each request, held in the records before it is sent, six attempts at most for one quiet stretch; after a start the server first waits for one complete round or 12 minutes.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 December 2026, all four runs completed; every point is answered in the member's record: three runs for the wish, nine points in all, one wrong sentence corrected, the others answered in the record, one run for the wake, six points, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A lasting wish can count at its first mention

- **Harm:** a wish that is meant to last is kept only after three or four mentions, on two days and in two sessions, so the person has to say it again and again. And at session start an old wish that was seen more often stood above every new one, so a full start text would lose the newest wish first. Both read in the code and confirmed by a trial on 26 December 2026. The start text of the development agent was not full on that day, so the second fault had cut nothing there yet.
- **Smallest change:** behind a switch that is off, the step that words a correction also says how long the wish holds. Only for a lasting one a second model compares the original with the stored sentence. If both agree and nothing stands against it, the wish is stored at once. Independent of the switch, the newest wish stands first at session start.
- **Left out on purpose:** the gate for repeats itself, every fault of the tool, wishes held back while the model was not available, and wishes with an end: their end is recorded, but nothing is ended by itself. Two opposite sentences can still share one entry, as before: the early yes is then taken back, but the sentence kept first stays, and a later opposite is not stored. This is a known limit and is to be solved before the switch is turned on.

### Summary of the change

correctionFirstMention.ts holds the two questions, the word check for an end and the rule that every doubt means no. The capture step asks, the ledger keeps the answers and takes them back when another wording comes under the same entry, the analyzer lets a judged preference cross, and the driver stores exactly the sentence that was judged.

### Decision-point inventory

One: whether a preference crosses at its first mention. Two models and fixed checks must agree; a single no is enough to keep the old gate. A sentence that loosens a rule never takes this way.

### 1. Over-block

A lasting wish with words that look like an end, for example "until" in another meaning, waits for repeats as before.

### 2. Under-block

A wish that both models take for lasting although it was meant once. It becomes one advisory line and can be removed.

### 3. Level-of-abstraction fit

Simplest sound route: the four existing steps of the correction loop. The judgment has its own file, so that the measured wording of the questions stands in one place.

### Framework generality

The first answer may come from any engine. The second counts only from the model it was measured on, whatever engine is the default; from another one the wish waits for repeats as before. Where a wish is stored and shown does not depend on the engine of the session.

### 4. Signal and authority

It decides only whether a wish is stored now or later. A stored wish is advice; it blocks and permits nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

Yes, two. With the switch on, the model that words a correction also says how long it holds, and for a lasting preference one more call asks a second model four questions. Fixed checks for an end, for length and for readable answers stand before and after it. The result decides only whether the wish is stored now or after repeats. Switched off, no judgment and no call is added.

### 5. Interactions

The gate for repeats, the grouping of reworded repeats and the weekly job stay as they are. The run at once uses the groups already known and asks no grouping questions. A group that also holds a sentence loosening a rule is left to the old way, so no approval question comes earlier than before.

### 6. External surfaces

The start text of a session: its order and one sentence in its first line. With the switch on, one more question to a model for each wish that is called lasting, sent through the same scrubbing as the first. POST /corrections/analyze takes one more field, firstMentionOnly. No message is sent to anyone.

### 7. Multi-machine posture

Each machine judges only the messages it received itself. The two answers and the way back to the message stay in its own ledger: they are not in the copy of a failure case for other machines and not in an HTTP answer. The stored wish travels like any other. An older version ignores the new column, and its own records leave it empty, which means the gate for repeats.

### 8. Rollback cost

Turn the switch off, which works at once, or revert the commit. The extra column in the ledger may stay; an older version ignores it. The order of the start text goes back with the revert.

### Conclusion

With the switch on, a wish that is clearly meant to last has to be said once. Every doubt keeps the old rule. The gate asks for three or four mentions, on two days and in two sessions (read in the code and tried on 26 December 2026).

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One question for each recorded wish that is called lasting, no second try. The run at once is started by one record, stores at most what was judged and starts nothing further.

### Evidence pointers

tests/unit/correction-first-mention.test.ts (new), PreferencesManager.test.ts, console-dated-preferences.test.ts, tests/integration/corrections-routes.test.ts, tests/e2e/correction-learning-lifecycle.test.ts, and one line of tests/e2e/correction-meaning-grouping-lifecycle.test.ts. The gate asks for three or four mentions, on two days and in two sessions (read in the code and tried on 26 December 2026).

### Seen before

- **Searched:** the correction loop from capture to session start, its specification and tests, the grouping of reworded repeats, the self-violation signal, open pull requests and waiting changes.
- **Found:** the capture step already words each correction with a model, the ledger keeps it, the analyzer decides, the driver stores. Each of the four gets a few lines; there is no second loop and no new store.
- **Set aside:** lowering the number of repeats for everything. That would also keep one-time orders and permissions. A word list alone was tried before and does not tell a lasting wish from an urgent order. One model alone was measured too: it took messages for lasting that were not, or that also gave a permission. Two models and the check for an end together held those back; one doubtful order about a single task still passed, in one of three runs. Limits of the measurement: the last wording of the second question was chosen after a fault was seen and asked again on the same sentences, so it is not proven on fresh ones; one reader judged the real messages; each message was tested alone, without the ones before it.
- **Differs:** the grouping of reworded repeats still helps where a wish is said again. This change is for the wish that is said once.

### Constitution check

The check ran three times on this record, on 26 December 2026, against 112 standards, the last time on the final text. It named nine points in all; one was a mistake in the text and is corrected, the others came back and are answered here.

- **Side-Effects Review Gate (first run only).** The section about judgments said that no model call is added. That was wrong. It now names both questions.
- **Intelligence Infers, Keywords Only Guard.** The word check for an end can hold back a lasting wish that uses "until" in another sense. Answer: it only guards. It never makes a wish count and never ends one; a hit means repeats are needed, which is the state before this change. In the measurement it stopped one mistake that both models had made.
- **Judgment Within Floors (repeats).** The number of repeats is not part of this change. It is the old gate, and it is the way out for every doubt.
- **Judgment Within Floors (length).** Both limits have a reason. The first model sees 1,000 characters of a message, so a longer one would be judged on a cut text. After a compaction the start text has room for about 1,200 characters, so one long sentence would push out the others.
- **Judgment Within Floors (two models, first run only).** One model alone was measured. It took permissions and mixed messages for lasting wishes. The second question is what keeps them out.
- **One Provider Is Enough.** An installation without the measured model keeps the gate for repeats and loses nothing it had. Another model may be allowed after it was measured on the same question.
- **User-Facing Fixes Ship Live.** The order of the start text works at once. The first mention is off because a wrongly kept wish acts on every later session. In the measurement one doubtful order still passed in one of three runs. The owner of the switch repeats the measurement with the finished words, starts on one agent and counts after one week.
- **Attributed Statements Trace to Their Source.** A stored wish is shown as a learned signal, not as a quotation. Whoever wants to credit the person looks up the message log, as the rule for attribution asks. The pointer stays local because it names a private conversation.
- **An Instar Agent Always Serves a Team.** Both capture paths take only the owner's own words. Words of other team members and forwarded text never become learned wishes. This was so before and is unchanged.
- **Observability.** Each judgment writes one line with a fixed reason word to the audit log, and the ledger keeps both answers. From these the owner of the switch counts kept, held back and wrong ones.

### Second-pass review

**Reviewer:** echo-no-security-stalls for the code and echo-jev for the meaning, not the author; echo-increasing-throughput also read the program lines
**Verdict:** PASS on the code

- Read on 26 December 2026. The first code reading found one older test that reads the route as text and would have gone red; its pattern now fits both forms. PASS on the final head b8298c10 at 00:26.
- "Qualifies" is said in one single place, behind all checks. An error, an unreadable answer, no named model or another model means no.
- The reader of the meaning asked for one tighter line in the second question: a wish for one conversation must not become a rule for everything. It is in, and the prompt built by the code is the same as the tested one.
- Known limit, to be solved before the switch is turned on: a later opposite wish under the same entry is not stored.

Tier 1. Runtime file: src/monitoring/correctionFirstMention.ts (new), CorrectionCaptureLoop.ts, CorrectionLedger.ts, CorrectionAnalyzer.ts, CorrectionLoopDriver.ts, src/core/PreferencesManager.ts, src/commands/server.ts, src/server/routes.ts, and the switch in types.ts, ConfigDefaults.ts, feature-ladders.json, templates.ts, PostUpdateMigrator.ts. Test file: tests/unit/correction-first-mention.test.ts (new), PreferencesManager.test.ts, console-dated-preferences.test.ts, tests/integration/corrections-routes.test.ts, tests/e2e/correction-learning-lifecycle.test.ts, and one line of tests/e2e/correction-meaning-grouping-lifecycle.test.ts.

- **Harm removed.** A wish that is meant to last is kept only after three or four mentions, on two days and in two sessions, so the person has to say it again and again. And at session start an old wish that was seen more often stood above every new one, so a full start text would lose the newest wish first. Both read in the code and confirmed by a trial on 26 December 2026. The start text of the development agent was not full on that day, so the second fault had cut nothing there yet.
- **Smallest change.** Behind a switch that is off, the step that words a correction also says how long the wish holds. Only for a lasting one a second model compares the original with the stored sentence. If both agree and nothing stands against it, the wish is stored at once. Independent of the switch, the newest wish stands first at session start.
- **Left out on purpose.** The gate for repeats itself, every fault of the tool, wishes held back while the model was not available, and wishes with an end: their end is recorded, but nothing is ended by itself. Two opposite sentences can still share one entry, as before: the early yes is then taken back, but the sentence kept first stays, and a later opposite is not stored. This is a known limit and is to be solved before the switch is turned on.
- **Over-block and under-block.** Over-block: a lasting wish that one of the checks does not trust still needs repeats; that is the state before this change. Under-block: both models can be wrong together and store a wish that was meant once. Then it is one advisory line at session start, below real instructions and safety, and it can be removed like any other.
- **Failure.** Every missing, unreadable or late answer means the gate for repeats. If the run at once fails, the record stays open and the weekly run finds it. The audit log keeps one fixed reason word for each judgment, never the text of the message.
- **Does the server wait?** No. The questions run in the queue that already words corrections, in the background and under its daily limit. The run at once is a call of the server to itself with a time limit, and nobody waits for it.
- **Layer and authority.** It decides only whether a wish is stored now or later. A stored wish is advice; it blocks and permits nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine judges only the messages it received itself. The two answers and the way back to the message stay in its own ledger: they are not in the copy of a failure case for other machines and not in an HTTP answer. The stored wish travels like any other. An older version ignores the new column, and its own records leave it empty, which means the gate for repeats.
- **External surfaces.** The start text of a session: its order and one sentence in its first line. With the switch on, one more question to a model for each wish that is called lasting, sent through the same scrubbing as the first. POST /corrections/analyze takes one more field, firstMentionOnly. No message is sent to anyone.
- **Rollback.** Turn the switch off, which works at once, or revert the commit. The extra column in the ledger may stay; an older version ignores it. The order of the start text goes back with the revert.

### Seen before

- **Searched:** the correction loop from capture to session start, its specification and tests, the grouping of reworded repeats, the self-violation signal, open pull requests and waiting changes.
- **Found:** the capture step already words each correction with a model, the ledger keeps it, the analyzer decides, the driver stores. Each of the four gets a few lines; there is no second loop and no new store.
- **Set aside:** lowering the number of repeats for everything. That would also keep one-time orders and permissions. A word list alone was tried before and does not tell a lasting wish from an urgent order. One model alone was measured too: it took messages for lasting that were not, or that also gave a permission. Two models and the check for an end together held those back; one doubtful order about a single task still passed, in one of three runs. Limits of the measurement: the last wording of the second question was chosen after a fault was seen and asked again on the same sentences, so it is not proven on fresh ones; one reader judged the real messages; each message was tested alone, without the ones before it.
- **Differs:** the grouping of reworded repeats still helps where a wish is said again. This change is for the wish that is said once.

### Constitution check

The check ran three times on this record, on 26 December 2026, against 112 standards, the last time on the final text. It named nine points in all; one was a mistake in the text and is corrected, the others came back and are answered here.

- **Side-Effects Review Gate (first run only).** The section about judgments said that no model call is added. That was wrong. It now names both questions.
- **Intelligence Infers, Keywords Only Guard.** The word check for an end can hold back a lasting wish that uses "until" in another sense. Answer: it only guards. It never makes a wish count and never ends one; a hit means repeats are needed, which is the state before this change. In the measurement it stopped one mistake that both models had made.
- **Judgment Within Floors (repeats).** The number of repeats is not part of this change. It is the old gate, and it is the way out for every doubt.
- **Judgment Within Floors (length).** Both limits have a reason. The first model sees 1,000 characters of a message, so a longer one would be judged on a cut text. After a compaction the start text has room for about 1,200 characters, so one long sentence would push out the others.
- **Judgment Within Floors (two models, first run only).** One model alone was measured. It took permissions and mixed messages for lasting wishes. The second question is what keeps them out.
- **One Provider Is Enough.** An installation without the measured model keeps the gate for repeats and loses nothing it had. Another model may be allowed after it was measured on the same question.
- **User-Facing Fixes Ship Live.** The order of the start text works at once. The first mention is off because a wrongly kept wish acts on every later session. In the measurement one doubtful order still passed in one of three runs. The owner of the switch repeats the measurement with the finished words, starts on one agent and counts after one week.
- **Attributed Statements Trace to Their Source.** A stored wish is shown as a learned signal, not as a quotation. Whoever wants to credit the person looks up the message log, as the rule for attribution asks. The pointer stays local because it names a private conversation.
- **An Instar Agent Always Serves a Team.** Both capture paths take only the owner's own words. Words of other team members and forwarded text never become learned wishes. This was so before and is unchanged.
- **Observability.** Each judgment writes one line with a fixed reason word to the audit log, and the ledger keeps both answers. From these the owner of the switch counts kept, held back and wrong ones.

### Framework generality

The first answer may come from any engine. The second counts only from the model it was measured on, whatever engine is the default; from another one the wish waits for repeats as before. Where a wish is stored and shown does not depend on the engine of the session.

## Member: An idle project is still woken when its assessment has stopped

- **Harm:** a project session goes quiet with work left. An outside check sees that and asks the server for a wake. The server decided only by the last assessment. If the part that assesses had stopped after a good look, or before its first one, that look never says "stalled". The server refused, nobody looked again, and the project stayed silent. Compared on 25 December 2026 with made-up data: one wake with Project Momentum off, none with it on. An overdue look alone is not enough to notice it: the next look can be planned up to an hour ahead. Measured on 26 December 2026 with a rule that counts only the overdue look: refused at 31, 45 and 72 minutes without a sign of life, woken at 74; and one minute after a start that followed an outage of 40 minutes, five of five idle projects were woken at once.
- **Smallest change:** the request can say that it is a fresh look at an idle session. The server then checks in its own records whether nobody is looking any more: the next look is more than 12 minutes overdue, or the sign of life of the checking part is older than 30 minutes and the last look older than 15. Looks from before the start of the server count only after the first complete round or 12 minutes. If a step is left that no wait holds, it opens or uses the episode and delivers one wake itself. The word of the caller alone changes nothing.
- **Left out on purpose:** the assessing part itself, the wake pass, the reservation of S10 projects, and the outside check, which its owner changes separately. An older check without the new field is answered as before.

### Summary of the change

src/core/MomentumStopgapBridge.ts decides from the records whether nobody is looking any more and plans a delivery. src/server/projectMomentumStopgapRoutes.ts delivers it through the existing stopgap route and gives the start time of the process. src/server/projectMomentumCaptureRuntime.ts writes the attempt down before the send and what became of it afterwards. src/server/projectMomentumS10Runtime.ts gives a throw of the router its own name, apart from an explicit failure. src/server/projectMomentumRuntime.ts passes the start time in a call that does not use it. One change in two halves, 1321 and 1324, counted as one. Tier 1.

### Decision-point inventory

One: whether the server may wake a project whose last assessment was not a stall. It may only if its own records show that nobody is looking any more, a runnable step no wait holds, and a session that is idle on this machine right now. Nobody is looking means: the next look is more than four intervals overdue, or the sign of life is older than 30 minutes and the last look older than 15.

### 1. Over-block

A frozen project is still refused until its look is 12 minutes overdue or the sign of life is 30 minutes old. That is wanted: until then the ordinary wake can still go out. After a start it waits for the first complete round, 12 minutes at most.

### 2. Under-block

A send that went out but was answered as failed leads to one more message at the next look of the outside check, 15 minutes later. That is how it was before. An attempt whose outcome is unknown can be followed by the next one after its check-back, to a session that is idle again. Above 50 due projects, after switching Project Momentum on again without a restart, or after the computer slept, an idle project can get one wake too early.

### 3. Level-of-abstraction fit

Simplest sound route: the answer to the wake request, the only place that sees the request, the records and the turn state together.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The delivery goes through the existing route, which already treats each framework in its own way.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The ordinary wake pass sends only on an assessment of at most 15 minutes, this delivery only on an older one. In S10 the reservation stays the only owner of the send. The existing stopgap-wake route answers as before; it shares one helper with the new delivery.

### 6. External surfaces

The wake request accepts one more field, staleIdle. Its answer can now be wake-delivered, with the way it was delivered, and can refuse with wake-refused. When the message router throws, the stopgap-wake answer now says send-unconfirmed instead of send-failed; both are a 503. No stored field and no setting changes.

### 7. Multi-machine posture

Only the machine that runs the session answers with a wake. Every other machine cannot see the turn state and refuses (turn-state-unknown). At the send the current owner is read again: if the conversation belongs to another machine by then, the wake is handed to that machine and not sent here. The records used are the complete replicated ones; an incomplete read refuses. The sign of life is one of these records, so every machine sees it. The start time is that of the process that answers.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The change adds one wake where there was none, under all existing refusals. On 25 and 26 December 2026, with made-up projects and the real route, plan, apply step and S10 intake: twelve frozen cases were each asked twice by the changed outside check. Each got exactly one wake from the server and none from the check itself. In six refusals nobody sent anything. When the record of a sent wake or the reply to it was lost, asking again at once and with the routes mounted anew on the same records sent nothing more. Without a sign of life: nothing at 29 minutes, one wake at 31, none when asked again. One minute after a start that followed an outage of 40 minutes: no wake. The replay of past stalls was also run once with the changed outside check itself, on the final state joined with main: all 113 cases pass and none is skipped, among them the ten that need that check.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The wake is one per request and per episode attempt, six attempts at most, then the request is refused as attempts-spent. The pause after a start ends by itself.

### Evidence pointers

tests/integration/project-momentum-stale-idle.test.ts, tests/unit/MomentumStopgapBridge.test.ts, tests/e2e/project-momentum-alive.test.ts, tests/unit/momentum-replay.test.ts. On 25 and 26 December 2026, with made-up projects and the real route, plan, apply step and S10 intake: twelve frozen cases were each asked twice by the changed outside check. Each got exactly one wake from the server and none from the check itself. In six refusals nobody sent anything. When the record of a sent wake or the reply to it was lost, asking again at once and with the routes mounted anew on the same records sent nothing more. Without a sign of life: nothing at 29 minutes, one wake at 31, none when asked again. One minute after a start that followed an outage of 40 minutes: no wake. The replay of past stalls was also run once with the changed outside check itself, on the final state joined with main: all 113 cases pass and none is skipped, among them the ten that need that check.

### Seen before

- **Searched:** both places that answer a wake request, every caller of the changed functions, aliases included, the wake pass and its age limit, the sign of life and the first round after a start, the stopgap delivery added with the S10 work, open changes in the same files.
- **Found:** the coverage answer already works out how overdue a project is and how old the sign of life is, but the wake decision used neither. Opening an episode alone would wake nobody, because the wake pass sends only on an assessment of at most 15 minutes.
- **Differs:** the delivery route for S7 and S10 projects exists and is used as it is.

### Constitution check

One completed run, 112 standards, six possible points. One led to better words in the record; five are answered here. No code changed.

- **Are 12 and 30 minutes proven limits?** They are not measured optima. Both existed before: 30 minutes is the limit of the outside check in the specification, and 12 minutes is four rounds, the point from which the last look is older than the 15 minutes the ordinary wake accepts. An earlier wake here could meet the ordinary one. A judgment by a model would need the very part that has stopped.
- **Time that has passed is not proof that nobody looks.** Right. It is a sign, and the record names three cases where it misleads. That is why it alone sends nothing: a runnable step must be left that no wait holds, and the session must be idle at that moment. The cost of a wrong sign is one message to an idle session.
- **Why six attempts?** The number is older than this change and is not altered. A send that certainly did not go out costs no attempt, so failures that clear up do not use them up. After six that did count, the request is refused as attempts-spent; progress ends the episode and with it the count.
- **Does it settle when everything keeps failing?** One request makes at most one send and never repeats by itself. An open episode is used again, never opened a second time, and only progress or having nothing to do ends it. So sustained failure means at most one try for each look of the outside check.
- **Another send after an unclear outcome can be a double.** Yes, and the record says so. The attempt is written down before the send and stays held until its check-back; only then, and only to a session that is idle again, the next one follows. Never repeating would bring back the fault this change repairs, a project left silent for good.
- **A session on this machine is not proof of ownership.** The record had left out a step that the code has: at the send the current owner is read again, and a wake for another machine is handed to it. The record now says so.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change. It read the four source files of the first half, the apply step, the S10 intake, the older delivery path and the new tests on 25 December 2026, first on the first version and then again on the final one. No Security Stalls read the second half, the missing sign of life and the pause after a start, on 26 December 2026. Increasing Throughput read the program lines of both halves, and Project Momentum, which owns the meaning, checked both.

**Verdict:** PASS on the code, by reading. Three gaps were found and repaired.

1. Project Momentum, which owns the meaning, found that a wake which went out but could not be recorded could be sent again at once. The attempt is now written down before the send and marked sent, or not made, afterwards. A lost record or a restart cannot send it twice.
2. Project Momentum also found that a lost reply was treated like a send that never happened. Only an answer that proves nothing went out now frees the attempt; anything unclear keeps it held until its check-back.
3. A receipt never starts a wake: it switches the new field off before the plan is made.
4. A send that went out but was answered as failed leads to one more message at the next look of the outside check. That is how it was before.
5. In the second half, Project Momentum found a caller of the changed function, imported under another name, that did not pass the start time. The author and two readers had missed it. It is repaired, and the whole program was type-checked against the state before: no new error.
6. The pause after a start stands before both ways of counting, so neither can go around it. Two limits are named: more than 50 due projects in one round, and no pause when Project Momentum is switched on again without a restart.

Tier 1. Runtime file: src/core/MomentumStopgapBridge.ts, src/server/projectMomentumStopgapRoutes.ts, src/server/projectMomentumCaptureRuntime.ts, src/server/projectMomentumS10Runtime.ts, src/server/projectMomentumRuntime.ts. Test file: tests/integration/project-momentum-stale-idle.test.ts, tests/unit/MomentumStopgapBridge.test.ts, tests/e2e/project-momentum-alive.test.ts, tests/unit/momentum-replay.test.ts.

- **Harm removed.** A project session goes quiet with work left. An outside check sees that and asks the server for a wake. The server decided only by the last assessment. If the part that assesses had stopped after a good look, or before its first one, that look never says "stalled". The server refused, nobody looked again, and the project stayed silent. Compared on 25 December 2026 with made-up data: one wake with Project Momentum off, none with it on. An overdue look alone is not enough to notice it: the next look can be planned up to an hour ahead. Measured on 26 December 2026 with a rule that counts only the overdue look: refused at 31, 45 and 72 minutes without a sign of life, woken at 74; and one minute after a start that followed an outage of 40 minutes, five of five idle projects were woken at once.
- **Smallest change.** The request can say that it is a fresh look at an idle session. The server then checks in its own records whether nobody is looking any more: the next look is more than 12 minutes overdue, or the sign of life of the checking part is older than 30 minutes and the last look older than 15. Looks from before the start of the server count only after the first complete round or 12 minutes. If a step is left that no wait holds, it opens or uses the episode and delivers one wake itself. The word of the caller alone changes nothing.
- **Left out on purpose.** The assessing part itself, the wake pass, the reservation of S10 projects, and the outside check, which its owner changes separately. An older check without the new field is answered as before.
- **Over-block and under-block.** A wake through the message router means that the router accepted the message, not that the session has read it; the answer says so. If Project Momentum has recorded a wake of its own as sent and then stops completely, nothing checks that wake back and further requests are still refused. One round looks at no more than 50 due projects and still counts as complete; above 50 the others could get their one wake early. The pause counts from the start of the server: when Project Momentum is switched off and on again without a restart, or when the computer slept, there is none, and each idle project with a step left can get one wake until the first round has run. When the reply to a wake of a project that is not enrolled is lost, one second wake is still possible, as before. Project Momentum is switched off on the running system today, so nothing changes there until it is switched on.
- **Failure.** Unreadable records, an unknown turn state, a failed send or an unreadable pause send nothing. If the attempt cannot be written down first, it is not sent. Without any sign of life at all, only a project enrolled for more than half an hour counts.
- **Does the server wait?** A second request while a wake is being delivered is refused at once instead of waiting. After a start of the server, looks from before it wait for the first complete round, 12 minutes at most.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that runs the session answers with a wake. Every other machine cannot see the turn state and refuses (turn-state-unknown). At the send the current owner is read again: if the conversation belongs to another machine by then, the wake is handed to that machine and not sent here. The records used are the complete replicated ones; an incomplete read refuses. The sign of life is one of these records, so every machine sees it. The start time is that of the process that answers.
- **External surfaces.** The wake request accepts one more field, staleIdle. Its answer can now be wake-delivered, with the way it was delivered, and can refuse with wake-refused. When the message router throws, the stopgap-wake answer now says send-unconfirmed instead of send-failed; both are a 503. No stored field and no setting changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** both places that answer a wake request, every caller of the changed functions, aliases included, the wake pass and its age limit, the sign of life and the first round after a start, the stopgap delivery added with the S10 work, open changes in the same files.
- **Found:** the coverage answer already works out how overdue a project is and how old the sign of life is, but the wake decision used neither. Opening an episode alone would wake nobody, because the wake pass sends only on an assessment of at most 15 minutes.
- **Differs:** the delivery route for S7 and S10 projects exists and is used as it is.

### Constitution check

One completed run, 112 standards, six possible points. One led to better words in the record; five are answered here. No code changed.

- **Are 12 and 30 minutes proven limits?** They are not measured optima. Both existed before: 30 minutes is the limit of the outside check in the specification, and 12 minutes is four rounds, the point from which the last look is older than the 15 minutes the ordinary wake accepts. An earlier wake here could meet the ordinary one. A judgment by a model would need the very part that has stopped.
- **Time that has passed is not proof that nobody looks.** Right. It is a sign, and the record names three cases where it misleads. That is why it alone sends nothing: a runnable step must be left that no wait holds, and the session must be idle at that moment. The cost of a wrong sign is one message to an idle session.
- **Why six attempts?** The number is older than this change and is not altered. A send that certainly did not go out costs no attempt, so failures that clear up do not use them up. After six that did count, the request is refused as attempts-spent; progress ends the episode and with it the count.
- **Does it settle when everything keeps failing?** One request makes at most one send and never repeats by itself. An open episode is used again, never opened a second time, and only progress or having nothing to do ends it. So sustained failure means at most one try for each look of the outside check.
- **Another send after an unclear outcome can be a double.** Yes, and the record says so. The attempt is written down before the send and stays held until its check-back; only then, and only to a session that is idle again, the next one follows. Never repeating would bring back the fault this change repairs, a project left silent for good.
- **A session on this machine is not proof of ownership.** The record had left out a step that the code has: at the send the current owner is read again, and a wake for another machine is handed to it. The record now says so.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The delivery goes through the existing route, which already treats each framework in its own way.
