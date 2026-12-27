# Side-Effects Review — Group: late answers are told by every agent, and a lost sign-in is seen in any wording

**Version / slug:** `group-late-answers-are-told-and-sign-ins-seen`

**Change class:** correction — corrects: observed: on 25 October 2026 the program wrote "Not logged in" instead of the known "Login expired", a wording the fixed list did not have; read in the code on 26 December 2026, only development agents say so when a message stays unanswered, and between 5 and 22 December 2026 the second judge gave no answer 34 times because its whole engine was down; on 26 December 2026 the phone pages for jobs and promises held their own equal copy of the owner check and the text cleaner of the pages for accounts and machines — surface: sessions that stand still at a sign-in message and the note a waiting person gets in the conversation and the pages for jobs, promises, accounts and machines on the phone, which show the same as before

1. **Harm, one per member:** (1) On 18 October 2026 two job sessions stood at a dead login for eight hours each and stalled every scheduled job of that machine for a day. A list of fixed phrases was the answer. On 25 October 2026 the program used another wording, which the list did not have. The next new wording would be missed again. (2) When a session stops or a sign-in runs out, a waiting message ended without a word on every agent that is not a development agent. The decision to change that was due on 15 December 2026 and was not taken. Between 5 and 22 December 2026 the second judge gave no answer 34 times, because the one engine it asked was down as a whole. (3) The phone pages for jobs and promises held their own copy of two small functions: who may read the page, and how free text is cleaned of secrets and shortened. A correction in one copy only would have left two different rules. No difference exists today.
2. **Smallest change:** (1) The fixed phrases stay the fast way. Only when none fits and a screen has stood still for a minute is one short line judged, once. The judge alone changes nothing: the stored login must really be refused. (2) A missing setting now means on, for telling only; no setting is written for anybody. When the first engine gives no answer, one more is asked in the same time. With nobody to ask, a running session is told once, after ten minutes. (3) The copy goes, and the first file uses the functions of the second under the same names: 30 lines go, 3 come.
3. **Left out:** (1) The known phrases and what they do, the repair of a sign-in, the limits of the login test, sessions of other engines, and the check for a waiting message. (2) Moving a conversation to another account or another engine, every setting an owner has made, the words of the existing notes, when they come, and who may ask whom. (3) The rule itself: the token or a device of the owner, everybody else is refused. Also the length of texts, the cleaning and every other page.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The known phrases, the repair of a sign-in and sessions of other engines stay as they are | group-late-answers-are-told-and-sign-ins-seen.md | upgrades/side-effects/late-answers-are-told-and-sign-ins-seen.eli16.md |
| Both actions, another account and another engine, stay off, and an off of the owner stays off | group-late-answers-are-told-and-sign-ins-seen.md | upgrades/side-effects/late-answers-are-told-and-sign-ins-seen.eli16.md |
| Who may read and what is shown stay as they are | group-late-answers-are-told-and-sign-ins-seen.md | upgrades/side-effects/late-answers-are-told-and-sign-ins-seen.eli16.md |

Two members, the one about the sign-in and the one about late answers, both change src/commands/server.ts, in two places more than 2,000 lines apart: one connects the judge of a sign-in message, the other reads the settings of the notes. The third member shares no file with them. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** the first two complete something that existed only in part, and the third removes a second copy, and they are independent. One test run serves them. Each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** The notes about a late answer end with monitoring.neverSilent.enabled set to false. The other two need none; a revert undoes them.

## Side-effects questions

1. **Over-block:** A session could be ended by mistake only if the stored login is refused and the screen stands still with nothing running; it could not go on anyway. A note can come although an answer is on its way; ten minutes for a running session and one shared note for all waiting messages keep that rare.
2. **Under-block:** An unsure judge, a used-up number of questions or tests, or a working stored login leave the session as before. A session that lives but is stuck, with nobody to ask, is told only as still running.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The judge of a sign-in message starts nothing alone: the stored sign-in must really be refused. The notes tell and move nothing. See docs/signal-vs-authority.md.
5. **Interactions:** two members change the start of the server in different places, and neither reads what the other writes. A known phrase always goes first and clears what was asked before; both ways share the limits of the login test. The second opinion asks only engines and accounts the agent already has, never the stuck one and never a paid key. The pages for jobs and promises read the owner check from the file of the pages for accounts and machines.
6. **External surfaces:** No page, button or message changes; a stuck conversation is repaired; Agents that said nothing until now send a note when an answer is late, and one sentence is new.
7. **Multi-machine posture:** each machine tells for the conversations it holds and checks the sign-ins of its own sessions, as before. Nothing new is sent to another machine. The phone pages answer on the machine that is asked, as before.
8. **Rollback cost:** revert the commit, or one member's files. No stored form changes. Switching the notes off on one agent needs no older version: monitoring.neverSilent.enabled set to false ends them.

## Framework generality

The notes about a late answer are the same for claude-code, codex-cli and gemini-cli. The check of a sign-in message works for sessions of claude-code only, as before; codex-cli and gemini-cli keep their own ways. The phone pages do not look at which one runs.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The sign-in message: without the repair 74 of 98 cases of the five test files pass and exactly 24 fail; with it, joined with main, all 3299 cases of the 207 named files pass (2835 unit, 247 integration, 217 end to end), and three more are switched off in main itself.
- The late answers: without the repair 304 of 321 cases of the five test files pass and exactly seventeen fail; with it, joined with main, all 19939 cases of the 271 named files pass over two runs (19580 unit, 146 integration, 213 end to end), and three more are switched off in main itself. In the first of the two runs one case failed; only a list in that test was corrected, no source.
- The owner check: a removal, so no test can fail before it; joined with main all 281 cases of the 19 named files pass (249 unit, 29 integration, 3 end to end), none skipped. The end-to-end test of the operations page then got one new expectation and ran again: both of its cases pass.

## 6b. Operator-surface quality

One sentence is new, for an agent that has nobody to ask, and the existing notes now come on every agent. No new button and no page.

## 6c. Delight the user

A late answer is told and not left to be guessed, and a stuck conversation is repaired when its sign-in has run out.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A sign-in message is judged once for each still screen and at most 200 times a day; a late answer brings at most two questions for each judgment, in the same time as one before, and the pauses between two judgments stay.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 December 2026 (one run each), every run completed; every point is answered in the member's record: eight possible points under five standards for the sign-in message, one of which corrected a sentence of its record, five possible points for the late answers, all answered in the text; two sentences of its record were corrected, no point for the owner check.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A session that needs a new sign-in is recognised in any wording

- **Harm:** seen on 18 October 2026: two job sessions stood at a dead login for eight hours each and stalled every scheduled job of that machine for a day. A list of fixed phrases was the answer. On 25 October 2026 the program used another wording, which the list did not have. The next new wording would be missed again.
- **Smallest change:** the fixed phrases stay the fast way. Only when none fits and a screen has stood still for a minute is one short line judged, once. The judge alone changes nothing: the stored login must really be refused.
- **Left out on purpose:** the known phrases and what they do, the repair of a sign-in, the limits of the login test, sessions of other engines, and the check for a waiting message.

### Summary of the change

One more way to notice a dead sign-in, proven by a real refusal before anything happens. Tier 1, the lightest of the review levels: it uses the existing steps, stores nothing, and going back undoes it. It was read as a security change all the same.

### Decision-point inventory

One: whether a still session is at a dead login. The judge gives a hint, the refusal by the provider is the proof, and the existing code acts.

### 1. Over-block

A session could be ended by mistake only if the stored login is refused and the screen stands still with nothing running. Then the session could not go on anyway.

### 2. Under-block

An unsure judge, a used-up number of questions or tests, a login about to run out, or a working stored login leave the session as before.

### 3. Level-of-abstraction fit

Simplest sound route: the session monitor already sees the screen and owns the step, and the account code already owns the login test. The judge is a small part of its own, so that it can be tested alone.

### Framework generality

Only sessions of claude-code are looked at, as with the fixed phrases: they alone show this program's sign-in message and have this login test. Sessions of codex-cli, gemini-cli and other frameworks are never asked about; a test shows it for a job session of another framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

One small model call is added: does the last short line of a still screen say that the login no longer works? It is asked once per still screen, at most 200 times a day, and each answer is counted under SessionManager.loginLineJudge as yes, no or error, without the line. A yes only starts the test of the stored login; what the provider answers decides.

### 5. Interactions

A known phrase always goes first and clears what was asked before. The login test shares its limits with the phrase path, so both together stay within them.

### 6. External surfaces

No page, button or message changes. A person notices it only because a stuck conversation is repaired.

### 7. Multi-machine posture

Each machine looks at the sessions it runs and at the logins stored on it. Nothing is sent to another machine and nothing is stored.

### 8. Rollback cost

Go back to the earlier version. Nothing is stored. Without going back: switching the login test off ends this too, because then nothing reads as refused.

### Conclusion

A dead sign-in is no longer found only by yesterday's words. The new way can point, but only a real refusal makes the agent act. Two sessions, eight hours each, on 18 October 2026; one new wording on 25 October 2026. How often a new wording was missed since then is not known, because a missed one leaves no line.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer is added. One question per still screen, at most 200 a day, and the test is repeated at most every ten minutes and within its own limit. A change of the screen starts anew.

### Evidence pointers

tests/unit/LoginLineJudge.test.ts, tests/unit/headless-spawn-reroute.test.ts, tests/unit/quota-poller-stale-process.test.ts, tests/integration/stale-process-login-expired.test.ts, tests/e2e/stale-process-login-expired-alive.test.ts. Two sessions, eight hours each, on 18 October 2026; one new wording on 25 October 2026. How often a new wording was missed since then is not known, because a missed one leaves no line.

### Seen before

- **Searched:** every caller of the phrase list, the monitor round for job sessions and for conversations, the login test and its limits, the code that marks an account, the existing judges and their masking.
- **Found:** the phrase path marks an account also when the login test gives no clear answer, because the phrase itself is evidence. A judged line is weaker, so there only a refused login counts.
- **Reused:** the masking and the model of the existing device-limit judge, the existing login test with its own limits, and the existing ways to end a job session or to hand a conversation to the recovery. No new store and no new timer.
- **Questions per day:** at most 200, counted in memory, so a restart begins a new count. A still screen costs one question however long it stands. A screen with a longer answer, a tool result, or text after the prompt costs none.
- **Honest limits:** when the login works but the session holds an old one, nothing is done, because that cannot be told from a healthy conversation. A login with under 15 minutes left is not tested. Masking covers recognised patterns only; a name in no such pattern stays in the line that is judged.
- **Found by the reader and repaired:** the first form kept an earlier "refused" and could have ended a job although the login had been renewed in the meantime.

### Constitution check

One completed run, 113 standards, eight possible points under five standards, answered.

- **Are the fixed bounds founded?** The minute, the ten minutes and the fifteen minutes are the existing bounds of the phrase path and of the login test, used again and not new. The one question per still screen and the 200 a day are new, plain cost limits: a screen that does not change gives no new information. What lies outside them stays as before this change. A wider reading of long answers and command output was left out on purpose, because there the words are often about somebody else's sign-in.
- **The phrase path may mark an account without a clear test.** That is the existing behaviour and is not changed. The new path is stricter: only a refusal counts.
- **Missed failures leave no record.** Before this change that was so. From now on every question is counted as yes, no or error under SessionManager.loginLineJudge, so it can be seen how often a new wording turns up.
- **The review said no model judgment is made.** That sentence was wrong and is corrected: one model question is named with its limits, its record and what it may decide.
- **Does it settle?** A changing screen starts the minute anew, so a busy session asks nothing. At most 200 questions a day, and the login test keeps its own limit of six for an account in twelve hours. A restart begins the day's count anew; the limit of the login test is separate.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the form and the whole code on 26 December 2026.

**Verdict:** PASS on the code, after one round of repairs

**Found in reading and repaired:** an earlier refusal was kept and could have ended a job although the login had been renewed or its folder could no longer be read. Now nothing is kept, and the refusal is asked again for the stored credential right before the step. A known phrase in between now starts the question anew. The check itself is limited to claude-code. Text after a later prompt is no longer taken for the last word. The judged line itself no longer reaches logs, signals or reports.

**Looked at and accepted:** masking covers recognised patterns only, and the texts say so. The last look starts no new call. After the reading only that wording was changed, in one comment and in the design.

Tier 1. Runtime file: src/core/LoginLineJudge.ts, src/core/SessionManager.ts, src/core/QuotaPoller.ts, src/core/InteractiveLoginExpiredRecovery.ts, src/commands/server.ts. Test file: tests/unit/LoginLineJudge.test.ts, tests/unit/headless-spawn-reroute.test.ts, tests/unit/quota-poller-stale-process.test.ts, tests/integration/stale-process-login-expired.test.ts, tests/e2e/stale-process-login-expired-alive.test.ts.

- **Harm removed.** Seen on 18 October 2026: two job sessions stood at a dead login for eight hours each and stalled every scheduled job of that machine for a day. A list of fixed phrases was the answer. On 25 October 2026 the program used another wording, which the list did not have. The next new wording would be missed again.
- **Smallest change.** The fixed phrases stay the fast way. Only when none fits and a screen has stood still for a minute is one short line judged, once. The judge alone changes nothing: the stored login must really be refused.
- **Left out on purpose.** The known phrases and what they do, the repair of a sign-in, the limits of the login test, sessions of other engines, and the check for a waiting message.
- **Over-block and under-block.** Over-block: a healthy session could be ended. The judge, a refused login and an unchanged screen must all agree, and the refusal is asked again right before the step. Under-block: a dead login stays unseen when the judge is unsure or the test gives no answer; that is as before.
- **Failure.** No key, no answer in four seconds, or masking that fails means "no", and nothing is sent unmasked. A login test without a clear answer is tried again after ten minutes. An error in the check is logged without the line and changes nothing.
- **Does the server wait?** Nobody waits. The question and the test run beside the monitor round.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks at the sessions it runs and at the logins stored on it. Nothing is sent to another machine and nothing is stored.
- **External surfaces.** No page, button or message changes. A person notices it only because a stuck conversation is repaired.
- **Rollback.** Go back to the earlier version. Nothing is stored. Without going back: switching the login test off ends this too, because then nothing reads as refused.
- LIVE: on with the installation.

### Seen before

- **Searched:** every caller of the phrase list, the monitor round for job sessions and for conversations, the login test and its limits, the code that marks an account, the existing judges and their masking.
- **Found:** the phrase path marks an account also when the login test gives no clear answer, because the phrase itself is evidence. A judged line is weaker, so there only a refused login counts.
- **Reused:** the masking and the model of the existing device-limit judge, the existing login test with its own limits, and the existing ways to end a job session or to hand a conversation to the recovery. No new store and no new timer.
- **Questions per day:** at most 200, counted in memory, so a restart begins a new count. A still screen costs one question however long it stands. A screen with a longer answer, a tool result, or text after the prompt costs none.
- **Honest limits:** when the login works but the session holds an old one, nothing is done, because that cannot be told from a healthy conversation. A login with under 15 minutes left is not tested. Masking covers recognised patterns only; a name in no such pattern stays in the line that is judged.
- **Found by the reader and repaired:** the first form kept an earlier "refused" and could have ended a job although the login had been renewed in the meantime.

### Constitution check

One completed run, 113 standards, eight possible points under five standards, answered.

- **Are the fixed bounds founded?** The minute, the ten minutes and the fifteen minutes are the existing bounds of the phrase path and of the login test, used again and not new. The one question per still screen and the 200 a day are new, plain cost limits: a screen that does not change gives no new information. What lies outside them stays as before this change. A wider reading of long answers and command output was left out on purpose, because there the words are often about somebody else's sign-in.
- **The phrase path may mark an account without a clear test.** That is the existing behaviour and is not changed. The new path is stricter: only a refusal counts.
- **Missed failures leave no record.** Before this change that was so. From now on every question is counted as yes, no or error under SessionManager.loginLineJudge, so it can be seen how often a new wording turns up.
- **The review said no model judgment is made.** That sentence was wrong and is corrected: one model question is named with its limits, its record and what it may decide.
- **Does it settle?** A changing screen starts the minute anew, so a busy session asks nothing. At most 200 questions a day, and the login test keeps its own limit of six for an account in twelve hours. A restart begins the day's count anew; the limit of the login test is separate.

### Framework generality

Only sessions of claude-code are looked at, as with the fixed phrases: they alone show this program's sign-in message and have this login test. Sessions of codex-cli, gemini-cli and other frameworks are never asked about; a test shows it for a job session of another framework.

## Member: Every agent tells you when an answer is late

- **Harm:** read in the code on 26 December 2026: when a session stops or a sign-in runs out, a waiting message ends without a word on every agent that is not a development agent. The decision to change that was due on 15 December and was not taken. Between 5 and 22 December 2026 the second judge also gave no answer 34 times, because the one engine it asked was down as a whole.
- **Smallest change:** telling only. The two actions that change something, another account and another engine, stay off. No setting is written for anybody; a missing setting now means on, and an owner's off stays off.
- **Left out on purpose:** both actions, every setting an owner has made, the words of the existing notes, when they come, and who may ask whom.

### Summary of the change

A feature that was tried on development agents is on for everybody, for telling only. Tier 1, the lightest of the review levels: it moves nothing, writes no setting, and an owner's off or going back ends it.

### Decision-point inventory

Two: whether an agent tells at all, now by a missing setting as on; and whom to ask for a second opinion when the first gives none. Neither moves an account or an engine.

### 1. Over-block

More agents send notes than before. Nothing is held back or refused.

### 2. Under-block

A session that lives but is stuck, with nobody to ask, is told only as still running. No cause is named, because none is known.

### 3. Level-of-abstraction fit

Simplest sound route: the settings are read in one small function that a test can call, instead of inside the start of the server. The judge knows whether anybody was asked, so it reports that, and the watcher only decides when to tell.

### Framework generality

The notes are the same for sessions of claude-code, codex-cli, gemini-cli and every other framework. The second judge comes from another framework first, then from another account of the same one.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment is made; an existing one now also runs on agents that are not development agents, where a late message can cost up to two calls of the second opinion instead of one. It asks only engines and accounts the agent already has, never the stuck one and never a paid key. What it finds is recorded as before, with the engine that was asked; "nobody could be asked" is recorded as its own case.

### 5. Interactions

It needs the ten-minute rule for a working session, on which it stands. It lands only when the changes that let queued answers count are installed, so that an answer already on its way brings no note.

### 6. External surfaces

The conversation in Telegram, Slack or the app: agents that said nothing until now send a note when an answer is late. One sentence is new.

### 7. Multi-machine posture

Each machine tells for the conversations it holds, as before. Nothing new is sent to another machine.

### 8. Rollback cost

Set monitoring.neverSilent.enabled to false on one agent, or go back to the earlier version for all. Nothing is stored in a new form.

### Conclusion

A late answer no longer ends in silence on most agents. The agent says what it knows, and says nothing about a cause when nobody could look. Counted on one agent from 20 November to 26 December 2026: ten notes were wrong, because an answer stood there already, all before 5 December; since then none. The count since then is small, so a rarer fault cannot be ruled out. That is why it is counted again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. At most two calls for each judgment, and the existing pauses between two judgments stay. All messages waiting in a conversation share one note, and none of them is told twice. If a provider stays down, the pauses grow and no further note comes. No timer is added.

### Evidence pointers

tests/unit/neverSilent-judge.test.ts, tests/unit/PostUpdateMigrator-neverSilent.test.ts, tests/unit/feature-delivery-completeness.test.ts, tests/integration/never-silent-routes.test.ts, tests/e2e/never-silent-alive.test.ts. Counted on one agent from 20 November to 26 December 2026: ten notes were wrong, because an answer stood there already, all before 5 December; since then none. The count since then is small, so a rarer fault cannot be ruled out. That is why it is counted again.

### Seen before

- **Searched:** where the switch is read, the list of development-only features, the judge and how it picks a second engine, the health information about engines and accounts, what an agent with one account experiences, and which Slack messages count as waiting.
- **Found:** an agent with one account and no key for the first judge has nobody it could ask. Every answer slower than two minutes would have brought "I couldn't tell why". That case now has its own words and waits ten minutes.
- **Found:** when the session's own account is not known, another account of the same engine could be the stuck one. It is no longer asked.
- **Reused:** the existing sign-in and usage information decides whom to ask. The brake that stops calls opens at usage limits and not when an engine answers too late, so it does not help here.
- **No paid way out:** only what the agent already has is asked. No paid key is added, and an account at its limit is not asked.
- **Counted again:** after 30 further notes or 14 days. If more than one in twenty was wrong, telling goes off for the others with the next release. That is a decision of the maintainers with the cases in front of them, not an automatic step. Notes without a judge are counted apart.
- **Honest limit of that count:** it covers only the agents the maintainers run themselves. Nobody reads the notes of other people's agents.
- **Found by the reader and repaired:** a session that ended while its screen stayed the same would have been passed over, and the person would have heard nothing.

### Constitution check

One completed run, 113 standards, five possible points, answered.

- **Can a burst of messages bring a burst of notes?** No. All messages waiting in a conversation share one note, which names their number, and a message that was told is not told again. The paper said "one note for each message"; that was wrong and is corrected.
- **Why two calls and not a third account?** The whole second opinion keeps the time it had, one minute. With two calls each has half a minute, and most answers come within that. A third would leave each too little. The next judgment, after its pause, may ask again.
- **Why ten minutes when nobody can be asked?** The note would say only that the session is running. For a working session it was counted that the answer often follows within ten minutes. What is urgent, a session that stopped, is told after about a minute and needs no judge.
- **Does it settle when a provider stays down?** Yes. The pauses between two judgments stay as they were, each judgment makes at most two calls, and a message that has been told brings no further note of this kind.
- **Is the limit of one in twenty a blind switch?** No. Nothing switches by itself. After the count the maintainers look at the cases and decide on the next release. The paper now says so.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code on 26 December 2026.

**Verdict:** PASS on the code, after one round of repairs

**Found in reading and repaired:** when a session ended and its screen stayed the same, the earlier verdict was used again and the stop was never told. Now a stopped session is always looked at anew. Tests cover the end in minute 0, 5 and 9.

**Found by the tests and repaired on the same day:** a line in the list of features was longer than its reader allows, which made the whole list unreadable. And an agent's handbook without the section on this feature never got it, because the update took a passage of another section for it.

**Looked at and accepted:** in Slack channels where the agent listens only when addressed, other messages never count as waiting. An owner's off stays off, and both actions stay off for an agent without settings.

Tier 1. Runtime file: src/monitoring/neverSilent/neverSilentWiring.ts, src/monitoring/neverSilent/ConversationSilenceJudge.ts, src/monitoring/neverSilent/NeverSilentWatcher.ts, src/monitoring/neverSilent/NeverSilentPolicy.ts, src/monitoring/neverSilent/NeverSilentStore.ts, src/commands/server.ts, src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/data/feature-ladders.json. Test file: tests/unit/neverSilent-judge.test.ts, tests/unit/PostUpdateMigrator-neverSilent.test.ts, tests/unit/feature-delivery-completeness.test.ts, tests/integration/never-silent-routes.test.ts, tests/e2e/never-silent-alive.test.ts.

- **Harm removed.** Read in the code on 26 December 2026: when a session stops or a sign-in runs out, a waiting message ends without a word on every agent that is not a development agent. The decision to change that was due on 15 December and was not taken. Between 5 and 22 December 2026 the second judge also gave no answer 34 times, because the one engine it asked was down as a whole.
- **Smallest change.** Telling only. The two actions that change something, another account and another engine, stay off. No setting is written for anybody; a missing setting now means on, and an owner's off stays off.
- **Left out on purpose.** Both actions, every setting an owner has made, the words of the existing notes, when they come, and who may ask whom.
- **Over-block and under-block.** Over-block: a note could come although an answer is on its way; ten minutes for a running session and one shared note for all waiting messages keep that small. Under-block: an agent whose owner switched the notes off stays silent, by their choice.
- **Failure.** If the first judge gives no answer, one more is asked, each with half of the time; a lone one keeps the whole. If nobody answers, the existing "couldn't tell why" note comes, as before. The first call is ended before the second begins.
- **Does the server wait?** No answer waits for this. The judging takes no longer than before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine tells for the conversations it holds, as before. Nothing new is sent to another machine.
- **External surfaces.** The conversation in Telegram, Slack or the app: agents that said nothing until now send a note when an answer is late. One sentence is new.
- **Rollback.** Set monitoring.neverSilent.enabled to false on one agent, or go back to the earlier version for all. Nothing is stored in a new form.
- LIVE: on with the installation. Telling is on for every agent; the two actions stay off.

### Seen before

- **Searched:** where the switch is read, the list of development-only features, the judge and how it picks a second engine, the health information about engines and accounts, what an agent with one account experiences, and which Slack messages count as waiting.
- **Found:** an agent with one account and no key for the first judge has nobody it could ask. Every answer slower than two minutes would have brought "I couldn't tell why". That case now has its own words and waits ten minutes.
- **Found:** when the session's own account is not known, another account of the same engine could be the stuck one. It is no longer asked.
- **Reused:** the existing sign-in and usage information decides whom to ask. The brake that stops calls opens at usage limits and not when an engine answers too late, so it does not help here.
- **No paid way out:** only what the agent already has is asked. No paid key is added, and an account at its limit is not asked.
- **Counted again:** after 30 further notes or 14 days. If more than one in twenty was wrong, telling goes off for the others with the next release. That is a decision of the maintainers with the cases in front of them, not an automatic step. Notes without a judge are counted apart.
- **Honest limit of that count:** it covers only the agents the maintainers run themselves. Nobody reads the notes of other people's agents.
- **Found by the reader and repaired:** a session that ended while its screen stayed the same would have been passed over, and the person would have heard nothing.

### Constitution check

One completed run, 113 standards, five possible points, answered.

- **Can a burst of messages bring a burst of notes?** No. All messages waiting in a conversation share one note, which names their number, and a message that was told is not told again. The paper said "one note for each message"; that was wrong and is corrected.
- **Why two calls and not a third account?** The whole second opinion keeps the time it had, one minute. With two calls each has half a minute, and most answers come within that. A third would leave each too little. The next judgment, after its pause, may ask again.
- **Why ten minutes when nobody can be asked?** The note would say only that the session is running. For a working session it was counted that the answer often follows within ten minutes. What is urgent, a session that stopped, is told after about a minute and needs no judge.
- **Does it settle when a provider stays down?** Yes. The pauses between two judgments stay as they were, each judgment makes at most two calls, and a message that has been told brings no further note of this kind.
- **Is the limit of one in twenty a blind switch?** No. Nothing switches by itself. After the count the maintainers look at the cases and decide on the next release. The paper now says so.

### Framework generality

The notes are the same for sessions of claude-code, codex-cli, gemini-cli and every other framework. The second judge comes from another framework first, then from another account of the same one.

## Member: The phone pages use one check of who may read

- **Harm:** the pages for jobs and promises on the phone held their own copy of two small functions: who may read the page, and how free text is cleaned of secrets and shortened. The pages for accounts and machines hold the same two. A correction in one copy only would have left two different rules for who may read. No difference exists today.
- **Smallest change:** the copy goes, and the first file uses the functions of the second and hands them on under the same names. 30 lines go, 3 come. The end-to-end test of the page gets one expectation more: a long text arrives cut and without a secret.
- **Left out on purpose:** the rule itself: the token or a device of the owner, everybody else is refused. Also the length of texts, the cleaning and every other page.

### Summary of the change

Two identical functions become one, handed on under the same names. No access rule changes. Tier 1.

### Decision-point inventory

None. No decision is added, moved or removed.

### 1. Over-block

None. No check is added or tightened.

### 2. Under-block

None. No check is removed or loosened.

### 3. Level-of-abstraction fit

Simplest sound route: the file that already holds the two functions; no third file for thirty lines.

### Framework generality

No difference between frameworks beyond what is named above.

### 4. Signal and authority

No authority changes. The owner check is the same function that already guards the second group of pages. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The first file now depends on the second. The second does not depend on the first, so there is no circle. Everything that imports the functions from the first file works as before.

### 6. External surfaces

None new. The same answers under the same addresses.

### 7. Multi-machine posture

Nothing is stored, sent or replicated in a new way. Each machine runs the same code as before. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.

### 8. Rollback cost

Revert the change. Nothing stored has to be repaired.

### Conclusion

There is one rule for who may read these pages. The removed and the kept functions were compared and are identical, including the refusal and the margin that keeps a cut secret recognisable.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, loop or automatic action is added.

### Evidence pointers

tests/unit, tests/integration and tests/e2e of the two groups of phone pages (existing; the end-to-end test of the operations page has one expectation more). The removed and the kept functions were compared and are identical, including the refusal and the margin that keeps a cut secret recognisable.

### Seen before

- **Searched:** both files, everything that imports the two functions, and the design paper of the pages, which names the copy as a way round a merge conflict.
- **Found:** the two bodies are identical. Both files have shipped, so the reason for the copy is gone.
- **Extend:** the existing functions are shared, no new file is made.

### Constitution check

One completed run on 26 December 2026, 113 standards, no point.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the whole difference on 26 December 2026.

**Verdict:** PASS on the code

1. The reader answered with a pass on the code of this head and named no fault.
2. The builder compared the two pairs of functions as well, and they are identical.

Tier 1. Runtime file: src/server/mobileOpsRoutes.ts. Test file: tests/unit, tests/integration and tests/e2e of the two groups of phone pages (existing; the end-to-end test of the operations page has one expectation more).

- **Harm removed.** The pages for jobs and promises on the phone held their own copy of two small functions: who may read the page, and how free text is cleaned of secrets and shortened. The pages for accounts and machines hold the same two. A correction in one copy only would have left two different rules for who may read. No difference exists today.
- **Smallest change.** The copy goes, and the first file uses the functions of the second and hands them on under the same names. 30 lines go, 3 come. The end-to-end test of the page gets one expectation more: a long text arrives cut and without a secret.
- **Left out on purpose.** The rule itself: the token or a device of the owner, everybody else is refused. Also the length of texts, the cleaning and every other page.
- **Over-block and under-block.** Over-block: none, no check is added or tightened. Under-block: none, no check is removed or loosened.
- **Failure.** As before: whoever is not the owner is refused, and an unreadable person counts as not the owner.
- **Does the server wait?** None. No new work at run time.
- **Layer and authority.** No authority changes. The owner check is the same function that already guards the second group of pages. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing is stored, sent or replicated in a new way. Each machine runs the same code as before. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.
- **External surfaces.** None new. The same answers under the same addresses.
- **Rollback.** Revert the change. Nothing stored has to be repaired.
- LIVE: on with the installation; no setting.

### Seen before

- **Searched:** both files, everything that imports the two functions, and the design paper of the pages, which names the copy as a way round a merge conflict.
- **Found:** the two bodies are identical. Both files have shipped, so the reason for the copy is gone.
- **Extend:** the existing functions are shared, no new file is made.

### Constitution check

One completed run on 26 December 2026, 113 standards, no point.

### Framework generality

No difference between frameworks beyond what is named above.
