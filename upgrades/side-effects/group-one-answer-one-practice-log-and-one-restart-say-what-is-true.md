# Side-Effects Review — Group: one answer, one practice log and one restart say what is true

**Version / slug:** `group-one-answer-one-practice-log-and-one-restart-say-what-is-true`

**Change class:** correction — corrects: observed: on 26 December 2026 the program held no part that can check an invite code, while the answer asked a person for one; on 25 December 2026 the practice check on writes suggested refusing saves that were right, because the recorded owner was out of date; read in the program on 26 December 2026 and shown by a test that fails on it: a restart that could not stop the old session went on and was reported as done — surface: the answer to a person without access when the agent is open by invitation only and the practice log of the check on writes and the result of restarting a session

1. **Harm, one per member:** (1) An agent that is open by invitation only answered a person without access with a request for an invite code. No part of the program can check such a code, so whatever the person sent, the same request came again. (2) On an agent with several machines a check in practice mode compares every save with the list of who owns which conversation. When the list was behind, it noted that a machine should not save the record of a session it was running itself. Nothing was refused, but a later decision to switch the check on would rest on that log. (3) When a restart could not stop the old session, it went on to the start all the same. The start found the old window under the same name, typed its text into it and reported the restart as done. It was the old session, as stuck as before. No live case is counted, because the server log says the restart was done in exactly this case.
2. **Smallest change:** (1) When nothing can check a code, the answer says that the owner decides who is added. The contact hint from the settings follows, as before. Both places take the sentence from one function. (2) In practice mode the check no longer notes or counts this one suggestion, and the constant that keeps the real mode shut says that the rule was found wrong and must be replaced first. (3) The refusal for a failed stop was already there for two special cases. Its condition is removed, so it covers every session.
3. **Left out:** (1) Who gets in, the other three policies, the minute between two answers, and every word when a checker is set. No code checker is built. (2) The verdict itself, the real mode, the refusal on a machine that is only on standby, all other suggestions and every setting. (3) Any new notice to a person; who hears of the refusal stays as it is for every other refusal of a restart.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A person without access reads that the owner decides who is added; with a checker every word stays | group-one-answer-one-practice-log-and-one-restart-say-what-is-true.md | upgrades/side-effects/one-answer-one-practice-log-and-one-restart-say-what-is-true.eli16.md |
| The practice check no longer notes one suggestion that was found wrong; its verdict and the real mode, which stays shut, are unchanged | group-one-answer-one-practice-log-and-one-restart-say-what-is-true.md | upgrades/side-effects/one-answer-one-practice-log-and-one-restart-say-what-is-true.eli16.md |
| After a failed stop nothing is typed into the old window and the restart ends with the refusal that two special cases already had | group-one-answer-one-practice-log-and-one-restart-say-what-is-true.md | upgrades/side-effects/one-answer-one-practice-log-and-one-restart-say-what-is-true.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was found wrong, two read in the program and one in a review of a log, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A restart is now refused when another stop of the same session is still running. The window then closes through that other stop, and the next message starts the conversation as usual.
2. **Under-block:** An owner who told people a code by hand gets no help; such a code was never checked. The setup and the architecture guide for agents still speak of a code and are not changed here. The practice log is now silent about this rule, so its silence proves nothing for it. That is written at the constant and twice in the specification. A stop that reports success although the window is still open is not noticed. A restart asked for over the web interface is answered before it runs, so its refusal stands only in the server log, as for every other refusal there.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A contact hint that itself speaks of a code is shown unchanged. The measure of the feature ladder reads the practice log and sees fewer notes; that cannot move it forward. The refusal comes before a restart from scratch clears the saved conversation, so nothing is lost by it. It uses a refusal code that account moves already treat as "try again later".
6. **External surfaces:** one sentence that a person without access reads; the practice log and the counters agents read hold one kind of note less; the callers of a restart receive the refusal as its result.
7. **Multi-machine posture:** as in the members' records: the machine that receives the message answers it, each machine keeps its own practice log, and a session is restarted only on the machine it runs on.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The answer is written by the message adapter and the check on saves sits below all sessions, and a restart stops and starts a session in one place; all three are the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Two of 39 cases of the two test files fail without the change: no code is asked for when nothing can check one, also on the next message, in both ways that answer.
- Four of 136 cases of the four test files fail without the change: two on the practice check, one on a save under an owner record that is behind, one end to end.
- Two of 52 cases of the test file fail without the change: one for an ordinary restart and one for a restart from scratch.

## 6b. Operator-surface quality

No new button. One answer has new words; the refusal of a restart keeps its words.

## 6c. Delight the user

A stranger is not sent in circles, and a restart that did not happen is not called done.

One sentence of an answer differs; no page of the dashboard or the app does.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. One endless exchange of the same request ends, and one start after a failed stop no longer happens.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, all three runs completed; every point is answered in the member's record: one run for the invitation answer, 113 standards, four points, answered in the record, one run for the practice check, 113 standards, two possible points, both answered in the record, one run for the restart, two possible points, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: No invite code is asked for that nobody can check

- **Harm:** an agent that is open by invitation only answered a person without access: "requires an invite code to join. Please reply with your invite code." Read on 26 December 2026: no part of the program sets a checker for such a code. People meet this on Telegram only. Whatever the person sent, the same request came again, without end.
- **Smallest change:** when nothing can check a code, the answer says who decides instead: "is open by invitation only. Its owner decides who is added." The hint from the settings on whom to contact follows, as before. Both places that wrote the old sentence now take it from one function.
- **Left out on purpose:** who gets in; the other three policies; the minute between two answers; everything that happens when a checker is set, word for word. The answer does not say that a request was passed on, because this policy tells nobody. No code checker is built.

### Summary of the change

inviteOnlyMessage in AuthGate.ts writes the sentence. The Telegram adapter and the shared gate call it and tell it whether a checker is set.

### Decision-point inventory

One: can a code be checked here? It is answered by whether a checker is set.

### 1. Over-block

None. The same people are turned away as before, with another sentence.

### 2. Under-block

None. An owner who had told people a code by hand gets no help from this change; such a code was never checked.

### 3. Level-of-abstraction fit

Simplest sound route: the sentence itself, in one place for both ways.

### Framework generality

The same for every engine: the answer is written by the message adapter, not by a session.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The hint from the settings is added as before. If that hint itself speaks of a code, it is shown unchanged.

### 6. External surfaces

One sentence that a person without access reads on Telegram, and on any other way that uses the shared gate with this policy.

### 7. Multi-machine posture

The machine that receives the message answers it, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A person without access reads who decides, not a request that leads nowhere. After the installation the answer is read in the installed program once; no message is sent for it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or further try is added; one endless exchange ends.

### Evidence pointers

tests/unit/telegram-invite-only-answer.test.ts, tests/unit/messaging-shared/AuthGate.test.ts. After the installation the answer is read in the installed program once; no message is sent for it.

### Seen before

- **Searched:** every place that asks for an invite code, every place that could set a checker, every caller of the shared gate, the words agents read about this policy, open pull requests and waiting changes.
- **Found:** the checker is declared in both ways and set in neither. On Telegram the adapter always answers by itself. WhatsApp uses the shared gate without a policy and says that no new users are accepted, so the shared answer is reached there only once a policy is set.
- **Found:** a line in the architecture guide for agents says that this policy requires a code, and the setup offers it that way. Both are named here and not changed.
- **Set aside:** building invite codes. That is a feature of its own with its own decisions.
- **Differs:** an administrator is told about a join request under another policy; here nobody is.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named four points; all are answered here.

- **Judgment Within Floors.** The minute between two answers to the same person is older than this change and is not touched. The new sentence asks for nothing back, so a second message within that minute needs an answer less than before.
- **Live-User-Channel Proof Before Done.** No message is sent to a real stranger for this. The tests send real updates through the real Telegram adapter and compare the whole sentence that would go out; the sending itself is the same call as before and is not changed.
- **Verify the State, Not Its Symbol.** Right as a limit: the sentence asks whether a checker is set, not whether it works. Today none is set anywhere, which is the fault seen. Whoever builds a checker answers for its failures; with one set, every word is as before.
- **Cross-Store Coherence Is an Invariant.** Right, and named openly: the setup and the architecture guide for agents still speak of a code. They are other texts for other readers, and the setup asks for a decision about what it offers instead. The finding was handed over on the same day, so that it gets an owner and a change of its own.

### Second-pass review

**Reviewer:** echo-no-security-stalls for the code, echo-one-decision-card for the words; none of them the author
**Verdict:** PASS on the code and on the words

- Both read on 26 December 2026, on head 5a224ce2.
- Code: both ways use the one function. Who gets in, the other policies, the minute between two answers and the way with a checker are unchanged. No other test or page expects the old sentence without a checker. The plan of exactly two failing cases fits the code.
- Words: the new sentence is true, asks for nothing, and does not claim that a request was passed on. With a checker the answer stays letter for letter.

Tier 1. Runtime file: src/messaging/shared/AuthGate.ts, src/messaging/TelegramAdapter.ts. Test file: tests/unit/telegram-invite-only-answer.test.ts, tests/unit/messaging-shared/AuthGate.test.ts.

- **Harm removed.** An agent that is open by invitation only answered a person without access: "requires an invite code to join. Please reply with your invite code." Read on 26 December 2026: no part of the program sets a checker for such a code. People meet this on Telegram only. Whatever the person sent, the same request came again, without end.
- **Smallest change.** When nothing can check a code, the answer says who decides instead: "is open by invitation only. Its owner decides who is added." The hint from the settings on whom to contact follows, as before. Both places that wrote the old sentence now take it from one function.
- **Left out on purpose.** Who gets in; the other three policies; the minute between two answers; everything that happens when a checker is set, word for word. The answer does not say that a request was passed on, because this policy tells nobody. No code checker is built.
- **Over-block and under-block.** Over-block and under-block: none, who gets in is not touched.
- **Failure.** If sending the answer fails, nothing else changes, as before.
- **Does the server wait?** No wait is added.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that receives the message answers it, as before.
- **External surfaces.** One sentence that a person without access reads on Telegram, and on any other way that uses the shared gate with this policy.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every place that asks for an invite code, every place that could set a checker, every caller of the shared gate, the words agents read about this policy, open pull requests and waiting changes.
- **Found:** the checker is declared in both ways and set in neither. On Telegram the adapter always answers by itself. WhatsApp uses the shared gate without a policy and says that no new users are accepted, so the shared answer is reached there only once a policy is set.
- **Found:** a line in the architecture guide for agents says that this policy requires a code, and the setup offers it that way. Both are named here and not changed.
- **Set aside:** building invite codes. That is a feature of its own with its own decisions.
- **Differs:** an administrator is told about a join request under another policy; here nobody is.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named four points; all are answered here.

- **Judgment Within Floors.** The minute between two answers to the same person is older than this change and is not touched. The new sentence asks for nothing back, so a second message within that minute needs an answer less than before.
- **Live-User-Channel Proof Before Done.** No message is sent to a real stranger for this. The tests send real updates through the real Telegram adapter and compare the whole sentence that would go out; the sending itself is the same call as before and is not changed.
- **Verify the State, Not Its Symbol.** Right as a limit: the sentence asks whether a checker is set, not whether it works. Today none is set anywhere, which is the fault seen. Whoever builds a checker answers for its failures; with one set, every word is as before.
- **Cross-Store Coherence Is an Invariant.** Right, and named openly: the setup and the architecture guide for agents still speak of a code. They are other texts for other readers, and the setup asks for a decision about what it offers instead. The finding was handed over on the same day, so that it gets an owner and a change of its own.

### Framework generality

The same for every engine: the answer is written by the message adapter, not by a session.

## Member: A running session may save its own record

- **Harm:** on an agent with several machines, a check in practice mode compares every save with the list of who owns which conversation. When that list was out of date, it noted that a machine should not be allowed to save the record of a session it was running itself. Reviewed on 25 December 2026, those suggestions were wrong. Nothing was refused, but the log is what a later decision to switch the check on would rest on.
- **Smallest change:** in practice mode the check no longer notes or counts this one suggestion, and the constant that keeps the real mode shut says that the rule was found wrong and must be replaced first.
- **Left out on purpose:** the verdict itself, the real mode, which stays shut, the refusal on a machine that is only on standby, the other suggestions, the shared conversation graph, the load reading and every setting.

### Summary of the change

recordDryRun returns before the would-refuse note when the store operation is saveSession. guardStoreWrite still returns the same answer in practice mode, and evaluate is unchanged. Tier 1.

### Decision-point inventory

None that is live. The verdict is unchanged; one practice note about it is left out.

### 1. Over-block

None. Nothing new is refused.

### 2. Under-block

Practice mode refuses nothing, before and after. The wrong rule still exists in the real mode, which a compiled constant keeps shut. The warning stands at that constant.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that writes practice notes leaves this one out; the verdict and its callers do not know about it.

### Framework generality

The check sits below all frameworks, where session records are saved. No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The check before a session is ended for its age asks the same guard and gets the same answer. Notes about saves that the new check would allow and the older guard refuses are still written. When both refuse, that is still counted. The measure of the feature ladder reads this log and will see fewer notes; its owner knows and corrects the entry.

### 6. External surfaces

The practice log and the counters of GET /write-admission no longer contain this one suggestion. No route, setting or stored data changes.

### 7. Multi-machine posture

Each machine keeps its own practice log and counters. Nothing is sent between machines. A machine that is only on standby still refuses the save, by the older guard.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The practice log no longer argues for a refusal that was wrong, and says where it is silent. Read on 26 December 2026: in practice mode this check always hands the decision to the older guard, so its suggestion never stopped a save.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/write-admission.test.ts, tests/unit/state-manager-write-admission.test.ts, tests/unit/session-manager-terminate.test.ts, tests/e2e/write-admission-lifecycle.test.ts. Read on 26 December 2026: in practice mode this check always hands the decision to the older guard, so its suggestion never stopped a save.

### Seen before

- **Searched:** every user of the check, its specification, changes of the last 14 days, open changes and the open initiatives.
- **Found:** recent changes touch only the load reading in the same file or register new routes.
- **Differs:** none touches what practice mode notes. How an owner is chosen is a separate matter.

### Constitution check

One completed run, 113 standards, two possible points. Both are answered; neither changed the code.

- **Observability.** True: practice mode also stops noting a real ownership conflict of this kind. The note could not tell one from the other, because it rests on the same record that was out of date, so it was no evidence for either. The point that the measure could then look better is met in three places: the constant that keeps the real mode shut, the specification at the log and the specification at the step to the real mode all say that silence proves nothing for this rule and that it must be replaced and proven separately.
- **No Manual Work.** The feature ladder reads the number of notes. Fewer notes make its entry stand still; they cannot move it forward, and a step forward needs a reviewed code change in any case. The owner of the entry has read this change and corrects the entry together with the decision about the rule. Changing it here would decide that question in advance.

### Second-pass review

**Reviewer:** No Security Stalls, which did not write the change, read the code. Safe Build, the owner of the check, and Simplify Instar read code and text. Claude Builder Three wrote the change and this summary of the three readings.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is in the runs named in this record, not in this reading.

1. The early return stands only where the new rule would refuse and the existing guard lets the save through, and only for the store operation saveSession.
2. The answer to the caller is fixed before the note is written. No save, no refusal on a standby machine and no write of the shared graph changes.
3. The real mode stays shut by the compiled constant. The warning there says that silence proves nothing.
4. A reader corrected the plan: neither counter rises, because this is a disagreement and not an agreement.
5. The other operation with the same rule, removing a session record, is still noted, so the recorder itself stays proven.

Tier 1. Runtime file: src/core/WriteAdmission.ts, and a comment in src/core/WriteDomainRegistry.ts. Test file: tests/unit/write-admission.test.ts, tests/unit/state-manager-write-admission.test.ts, tests/unit/session-manager-terminate.test.ts, tests/e2e/write-admission-lifecycle.test.ts.

- **Harm removed.** On an agent with several machines, a check in practice mode compares every save with the list of who owns which conversation. When that list was out of date, it noted that a machine should not be allowed to save the record of a session it was running itself. Reviewed on 25 December 2026, those suggestions were wrong. Nothing was refused, but the log is what a later decision to switch the check on would rest on.
- **Smallest change.** In practice mode the check no longer notes or counts this one suggestion, and the constant that keeps the real mode shut says that the rule was found wrong and must be replaced first.
- **Left out on purpose.** The verdict itself, the real mode, which stays shut, the refusal on a machine that is only on standby, the other suggestions, the shared conversation graph, the load reading and every setting.
- **Over-block and under-block.** Over-block: none, nothing new is refused. Under-block: none in practice mode, which refuses nothing; the wrong rule stays in the real mode, which stays shut.
- **Failure.** If the owner record cannot be read, the save is treated the same way: the older guard decides and nothing is noted. Any other failure in the check is still recorded and falls back to the older guard.
- **Does the server wait?** No. One comparison of two words in memory, and less is written than before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own practice log and counters. Nothing is sent between machines. A machine that is only on standby still refuses the save, by the older guard.
- **External surfaces.** The practice log and the counters of GET /write-admission no longer contain this one suggestion. No route, setting or stored data changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every user of the check, its specification, changes of the last 14 days, open changes and the open initiatives.
- **Found:** recent changes touch only the load reading in the same file or register new routes.
- **Differs:** none touches what practice mode notes. How an owner is chosen is a separate matter.

### Constitution check

One completed run, 113 standards, two possible points. Both are answered; neither changed the code.

- **Observability.** True: practice mode also stops noting a real ownership conflict of this kind. The note could not tell one from the other, because it rests on the same record that was out of date, so it was no evidence for either. The point that the measure could then look better is met in three places: the constant that keeps the real mode shut, the specification at the log and the specification at the step to the real mode all say that silence proves nothing for this rule and that it must be replaced and proven separately.
- **No Manual Work.** The feature ladder reads the number of notes. Fewer notes make its entry stand still; they cannot move it forward, and a step forward needs a reviewed code change in any case. The owner of the entry has read this change and corrects the entry together with the decision about the rule. Changing it here would decide that question in advance.

### Framework generality

The check sits below all frameworks, where session records are saved. No difference between claude-code, codex-cli and gemini-cli.

## Member: A restart that could not stop the old session is not reported as done

- **Harm:** when a restart cannot stop the old session, it goes on to the start all the same. The start finds the old window under the same name, types its text into it and reports the restart as done. The session is the old one, as stuck as before. No live case is counted: the server log says "Refreshed" in exactly this case and cannot show one. A test that fails on the old code shows the fault.
- **Smallest change:** the refusal for a failed stop was already there, but only for moves of Codex accounts and for sessions bound to no conversation. Its condition is removed, so it covers every session. No setting removes the fault, and nothing is added.
- **Left out on purpose:** any new notice to a person. Who hears of the refusal stays as it is for every other refusal of a restart.

### Summary of the change

When the old session could not be stopped, the restart went on, found the old window under the same name, typed into it and was reported as done. The refusal that already covered two special cases now covers all sessions. Tier 1, one runtime file.

### Decision-point inventory

`whether a restart goes on after a failed stop` — invariant; basis: enumerable-domain; evidence: the stop answers yes or no, and after a no the old window still holds the name the new session needs.

### What happens in both cases

Before: after a failed stop the restart typed into the old window and was reported as done. After: it ends with the refusal "could not be stopped; it was not restarted", and nothing is typed. A restart whose stop worked goes on as before.

### 1. Over-block

A restart is now refused when another stop of the same session is still running. The window then closes through that other stop, and the next message starts the conversation as usual.

### 2. Under-block

A stop that reports success although the window is still open would not be noticed here. A stop is reported as failed only when the terminal does not confirm that the window is gone.

### 3. Level-of-abstraction fit

The check stands where it stood, between the stop and the start, in the one place that restarts sessions.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The refusal comes before a restart "from scratch" clears the saved conversation, so nothing is lost by it. It uses a refusal code that already exists and that account moves already treat as "try again later". The attempt still counts for the limit against restart loops.

### 6. External surfaces

The result that the callers of a restart receive. The Telegram command /restart shows a refused restart to the person once the change that carries refusals there is installed as well. Account moves and the recovery of a stuck session receive the refusal as their result. The restart request over the web interface is answered before the restart runs; a refusal is written only into the server log there, as for every other refusal of that kind.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; a restart that did not happen is no longer reported as done

### 7. Multi-machine posture

The same on every machine: a session is stopped and started only on the machine it runs on.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, two possible violations.

- **A Refusal Stays a Refusal.** Partly right, and said openly: a restart asked for over the web interface is answered before it runs, so its refusal is only in the server log. That holds for every refusal of a restart there and is older than this change. Not changed here: the answer would have to wait for the restart, which is another mechanism. Before this change the same restart was reported as done; now at least the log is true.
- **No Deferrals.** Answered: the change that shows a refused restart in Telegram is not a plan. It is finished, reviewed and in the queue for landing ahead of this one. This change does not need it to be correct.

### Conclusion

A restart is reported as done only when the old session was stopped. A first refusal of this kind in the server log is the live proof.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing new. No registered class names this fault.

### Evidence pointers

tests/unit/SessionRefresh.test.ts.

### Seen before

- **Searched:** the calls of the restart in the source, the tests that describe a failed stop, and our own notes about restarts that reuse an old window.
- **Found:** the same refusal for two special cases, with a note in the code that names this fault, and one test for it.
- **Differs:** neither covers an ordinary conversation.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading (2026-12-26), on the exact commit of this package. The reader asked that the records name the callers that show the refusal, which they do.

Tier 1. One runtime file, src/core/SessionRefresh.ts. Test file: tests/unit/SessionRefresh.test.ts.

- **Harm removed.** When a restart cannot stop the old session, it goes on to the start all the same. The start finds the old window under the same name, types its text into it and reports the restart as done. The session is the old one, as stuck as before. No live case is counted: the server log says "Refreshed" in exactly this case and cannot show one. A test that fails on the old code shows the fault.
- **Smallest change.** The refusal for a failed stop was already there, but only for moves of Codex accounts and for sessions bound to no conversation. Its condition is removed, so it covers every session. No setting removes the fault, and nothing is added.
- **Left out on purpose.** Any new notice to a person. Who hears of the refusal stays as it is for every other refusal of a restart.
- **In both cases.** Before: after a failed stop the restart typed into the old window and was reported as done. After: it ends with the refusal "could not be stopped; it was not restarted", and nothing is typed. A restart whose stop worked goes on as before.
- **Over-block.** A restart is now refused when another stop of the same session is still running. The window then closes through that other stop, and the next message starts the conversation as usual.
- **Under-block.** A stop that reports success although the window is still open would not be noticed here. A stop is reported as failed only when the terminal does not confirm that the window is gone.
- **Layer and authority.** The check stands where it stood, between the stop and the start, in the one place that restarts sessions. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The refusal comes before a restart "from scratch" clears the saved conversation, so nothing is lost by it. It uses a refusal code that already exists and that account moves already treat as "try again later". The attempt still counts for the limit against restart loops.
- **Multi-machine posture.** The same on every machine: a session is stopped and started only on the machine it runs on.
- **External surfaces.** The result that the callers of a restart receive. The Telegram command /restart shows a refused restart to the person once the change that carries refusals there is installed as well. Account moves and the recovery of a stuck session receive the refusal as their result. The restart request over the web interface is answered before the restart runs; a refusal is written only into the server log there, as for every other refusal of that kind.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, two possible violations.

- **A Refusal Stays a Refusal.** Partly right, and said openly: a restart asked for over the web interface is answered before it runs, so its refusal is only in the server log. That holds for every refusal of a restart there and is older than this change. Not changed here: the answer would have to wait for the restart, which is another mechanism. Before this change the same restart was reported as done; now at least the log is true.
- **No Deferrals.** Answered: the change that shows a refused restart in Telegram is not a plan. It is finished, reviewed and in the queue for landing ahead of this one. This change does not need it to be correct.

### Seen before

- **Searched:** the calls of the restart in the source, the tests that describe a failed stop, and our own notes about restarts that reuse an old window.
- **Found:** the same refusal for two special cases, with a note in the code that names this fault, and one test for it.
- **Differs:** neither covers an ordinary conversation.
