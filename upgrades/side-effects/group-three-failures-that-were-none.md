# Side-Effects Review — Group: three failures that were none

**Version / slug:** `group-three-failures-that-were-none`

**Change class:** correction — corrects: observed: on 2026-12-24 the log called 111 of 145 compaction recoveries failed although the user already had an answer in every one of them; on the same day one server logged 17 times, every 30 minutes, that renaming a topic failed, and never why; and on 6 and 7 December 2026 the server gave up 3 of 3 throttled sessions and restarted them on another login, although in 2 of them the model had already answered — surface: the outcome of a compaction recovery, the renaming of a Telegram topic, and the recovery after a server-side throttle or API error

1. **Harm, one per member:** (1) On 24 December 2026 the log called 111 of 145 compaction recoveries failed although the user already had an answer in every one of them. (2) One server asked Telegram every 30 minutes to give a topic the name it already had, logged 17 failures that day, and never why. (3) In December 2026 the server gave up 3 of 3 throttled sessions and restarted them on another login, although in 2 of them the model had already answered.
2. **Smallest change:** a recovery with nothing to send ends as nothing to recover; the answer that a topic already has its name counts as done, and any other failure is logged with its reason; and a throttled session is looked up by its exact id and has recovered when the model gave a real answer.
3. **Left out:** the older direct way of recovery, comparing names before asking Telegram, the number and spacing of the nudges, the rule that a session given up moves to another login, and a setting. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A recovery without an open message has its own outcome | group-three-failures-that-were-none.md | upgrades/side-effects/three-failures-that-were-none.eli16.md |
| The answer counts as done, other failures say why | group-three-failures-that-were-none.md | upgrades/side-effects/three-failures-that-were-none.eli16.md |
| The transcript is found by the exact id | group-three-failures-that-were-none.md | upgrades/side-effects/three-failures-that-were-none.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** in all three the server called something failed that had succeeded, and one test run serves them. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. A recovery after a compaction, the name of a topic and a throttled session are three separate paths.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** a session that is gone, a conversation without a readable message and a refused rename stay failures. A throttled session without an id or a file is judged by growth, as before.
3. **Level of abstraction:** each change sits where the wrong word was chosen.
4. **Signal vs authority:** no new authority. The rule that moves a session to another login is unchanged; it now starts from a true reading. See docs/signal-vs-authority.md.
5. **Interactions:** fewer sessions are restarted after a throttle, because an answer that came is seen.
6. **External surfaces:** three plain log lines. The notices to a person keep their words. No route, setting or stored format changes.
7. **Multi-machine posture:** machine-local by design: each machine reads its own sessions and its own log. The name of a topic is one and the same for all.
8. **Rollback cost:** revert the commit, or one member's files. Nothing has to be repaired.

## Framework generality

The compaction and rename members have no branch on claude-code, codex-cli or gemini-cli. The throttle member looks up a Claude session by its id; every other session is judged by growth, as before.

## Self-action

unbounded-self-action: no loop, timer or retry is added. An existing request every 30 minutes ends when Telegram confirms the name.

## 6b. Operator-surface quality

No page or button changes. The notice that the server cannot get through no longer comes for a session that is at work.

## 6c. Delight the user

A session that has already answered is no longer interrupted by a restart.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** each of the three paths was built to report a failure; none could say that nothing was wrong.
- **Differs:** no earlier change gave these cases their own outcome.

## Constitution check

Checked once for each change on 24 December 2026; every possible finding is answered in the member's record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: Nothing to recover is not a failure

- **Harm:** when the memory of a session is shortened, the server checks whether a message of the user still waits for an answer. If none waits, it sends nothing, and that is right. But it wrote a warning, failed. On 24 December 2026 between 06:13 and 13:33 this happened 111 times in 145 cases. Compared with the saved conversations, the last real message was the own answer of the agent in all 111; no session was gone. A recovery that really fails cannot be seen among them.
- **Smallest change:** the step that builds the recovery text says nothing-to-recover when it has read the last real message and it is the own one of the agent, and the sentinel ends with that word and one plain log line. A session that is gone, or a conversation without a readable message, stays a failure.
- **Left out on purpose:** the older direct route, whose yes or no answer cannot tell the reasons apart and which stays a failure; Slack; a new event, counter or page; and the search for the transcript of a session, which finds none on this machine and is a separate fault.

### Summary of the change

One more outcome of the build step and one more end state of the sentinel. Tier 1, two runtime files.

### Decision-point inventory

One, unchanged: whether a recovery text is sent. It is sent in the same cases as before. Only the reason for not sending is passed on.

### 1. Over-block

Nothing is blocked. A waiting user message is recovered as before; a test holds this.

### 2. Under-block

A true failure must not hide behind the new word. It is used in one place, after a real message of the agent was read. A session that is gone and an unreadable conversation stay failures, and tests hold both.

### 3. Level-of-abstraction fit

Simplest sound route: the build step already knows the reason and threw it away. Guessing it later from the log would be worse.

### Framework generality

The step that changes reads the conversation, not the engine. It has no branch on claude-code, codex-cli or gemini-cli; other engines reach it as before or take the direct route as before.

### 4. Signal and authority

Mechanical state, without a judgment. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The guard that keeps a session alive during a recovery is released at the same moment as before. The rate limit sentinel asks the same question and gets the same answer. The heal ladder never uses the build step.

### 6. External surfaces

None. One line of a local log reads differently.

### 7. Multi-machine posture

Machine-local on purpose, as before: the text is typed into a terminal session that exists only on the machine that runs it, so only that machine can recover it and know the outcome. The state lives for seconds, in memory. machine-local-justification: hardware-bound-resource.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The log calls a recovery failed only when something failed or could not be read.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer, retry or message.

### Evidence pointers

tests/unit/CompactionSentinel-idle-gated-fallback.test.ts, tests/e2e/compaction-idle-gated-fallback-lifecycle.test.ts

### Seen before

- **Searched:** landed and open changes about compaction recovery, docs/specs/context-budget-layered-summaries.md, and everything in src that reads the outcome.
- **Found:** the idle-gated fallback introduced the build step with one word for both cases. No later change touches it.
- **Differs:** nothing is sent more or less often. Only the name of the outcome changes, where the reason is known.

### Constitution check

One run, completed, one possible finding.

- **An Instar Agent Is Always a Multi-Machine Entity.** The finding says that the record keeps the state on one machine with a general label and no concrete reason. The reason is now named under "Multi-machine posture": the recovery text is typed into a terminal session that exists only on the machine that runs it. The state was kept there before this change, lives for seconds and is not extended. A conversation that moves is recovered by the machine that then runs it.

### Second-pass review

**Reviewer:** Ladder Operations, not the author (message 433caef1, code reading of head 0b51d0ca with its callers on 24 December 2026).

Verdict: PASS. Only a real last message of the agent itself counts as nothing to recover. A dead session and an unreadable history stay failures, also at the last look before sending, where the old word recovered was untrue. Both users of the text builder ask for an object, so the new word needs nothing there. Five seconds instead of thirty is right for a second shortening of the same session. The source-text cases are enough for the decision in server.ts, because the class itself is tested by behaviour. Main changed src/commands/server.ts since the base, so the group waits for a release.

Tier 1. Runtime files: src/monitoring/CompactionSentinel.ts and src/commands/server.ts. Also one row of docs/decision-surface-inventory.md. Test files: tests/unit/CompactionSentinel-idle-gated-fallback.test.ts, tests/e2e/compaction-idle-gated-fallback-lifecycle.test.ts.

- **Harm removed.** When the memory of a session is shortened, the server checks whether a message of the user still waits for an answer. If none waits, it sends nothing, and that is right. But it wrote a warning, failed. On 24 December 2026 between 06:13 and 13:33 this happened 111 times in 145 cases. Compared with the saved conversations, the last real message was the own answer of the agent in all 111; no session was gone. A recovery that really fails cannot be seen among them.
- **Smallest change.** The step that builds the recovery text says nothing-to-recover when it has read the last real message and it is the own one of the agent, and the sentinel ends with that word and one plain log line. A session that is gone, or a conversation without a readable message, stays a failure.
- **Left out on purpose.** The older direct route, whose yes or no answer cannot tell the reasons apart and which stays a failure; Slack; a new event, counter or page; and the search for the transcript of a session, which finds none on this machine and is a separate fault.
- **Who reads the outcome.** This is the point to look at. Nothing in src listens to the failed event; no route, count or notice is made from it. The server asks only whether a recovery is still active, and the new outcome answers no, as a failure does. The log is the only reader.
- **When it is said.** Only after the last 20 entries were read and a real message of the agent was the newest. Status notices and delivery marks are skipped by the same filter as before.
- **What it does not say.** It does not say that the agent has its full memory back. It says that no user waits. A session that was doing work of its own gets no briefing on this route, as before.
- **Stricter at the last look.** Before sending, the server looks again. A session that was gone at this moment used to end as recovered; it now ends as failed. An answer given meanwhile ends as nothing to recover.
- **Time.** The entry of a recovery that ended with nothing to do is released after 5 seconds, like a successful one; before, it was kept for 30 like a failure, and a new compaction in that time was not looked at. A failure keeps its 30 seconds.
- **Log text.** The failure at the build step now reads "recovery text declined (session gone or no readable message)". Nothing in src, scripts or tests reads the old sentence of this step.
- **Multi-machine posture.** Machine-local on purpose, as before: the text is typed into a terminal session that exists only on the machine that runs it, so only that machine can recover it and know the outcome. The state lives for seconds, in memory. machine-local-justification: hardware-bound-resource.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair; the outcome is held in memory only.

### Seen before

- **Searched:** landed and open changes about compaction recovery, docs/specs/context-budget-layered-summaries.md, and everything in src that reads the outcome.
- **Found:** the idle-gated fallback introduced the build step with one word for both cases. No later change touches it.
- **Differs:** nothing is sent more or less often. Only the name of the outcome changes, where the reason is known.

### Constitution check

One run, completed, one possible finding.

- **An Instar Agent Is Always a Multi-Machine Entity.** The finding says that the record keeps the state on one machine with a general label and no concrete reason. The reason is now named under "Multi-machine posture": the recovery text is typed into a terminal session that exists only on the machine that runs it. The state was kept there before this change, lives for seconds and is not extended. A conversation that moves is recovered by the machine that then runs it.

### Framework generality

The step that changes reads the conversation, not the engine. It has no branch on claude-code, codex-cli or gemini-cli; other engines reach it as before or take the direct route as before.

## Member: A topic that has its name is renamed

Tier 1. Runtime file: src/messaging/TelegramAdapter.ts, the function `editForumTopic`. Test file: tests/unit/chief-of-staff-topic.test.ts. The specification says that the title follows the display name; that stays true and its text is unchanged.

- **Harm removed.** One server asked Telegram every 30 minutes to rename the Chief of Staff topic, and logged each time that it failed: 17 times on 24 December 2026 between 14:28 and 21:22 UTC, and it would have gone on for ever. The log never said why, because the reason was thrown away.
- **Cause.** What is proven: this server knows the id of the topic but holds no record of a name given to it, which happens when a machine takes the topic over from another one; and its own list of names already shows exactly the name it asks for. What is not proven: the answer of Telegram itself, because it was thrown away. TOPIC_NOT_MODIFIED is the answer these facts point to. If it was another one, the first pass after the update logs it.
- **Smallest change.** When Telegram answers that the topic already has this name, the rename counts as done, so the caller records the name and stops asking; any other failure is logged with its reason, without the bot token.
- **Left out on purpose.** Comparing the name before asking (the own list of names can be out of date), a new state key, the words "will retry next boot" in the older warning, and the same silence of other calls.
- **Which answer counts.** Only status 400 together with the word TOPIC_NOT_MODIFIED, which Telegram uses for topics only. Everything else stays a failure.
- **One log line reads oddly once.** The Chief of Staff code then logs "renamed to" one time, although Telegram changed nothing. The line of the adapter before it says that the name was there already.
- **The name is shared once.** A confirmed name goes into the list of names and to the other machines, as after a real rename. That is right: Telegram has just confirmed it.
- **Other callers.** The names of the lifeline and dashboard topics and of agent conversations use the same function. They too now see "done" for a name that is there, and a reason in the log otherwise.
- **More log.** One extra line for each failed rename, beside the warning that is there already.
- **Token.** The usual errors hold a cut-out address. An error of the network layer could quote the full one, so the token is cut out of every reason. A test holds this.
- **Multi-machine posture.** Only the machine that serves the conversation renames, as before. The confirmed name is shared with the other machines by the existing path, as after any rename. No new state.
- **External surfaces.** One request to Telegram every 30 minutes less.
- **Rollback.** Revert the commit. A recorded name may stay; it is right.

### Seen before

- **Searched:** landed and open changes about editForumTopic, TOPIC_NOT_MODIFIED and the names of topics.
- **Found:** #3591 brings names and renames of topics to every machine; it does not look at a refused rename. An edited message that is not modified is handled already, by its own evidence for messages (`TelegramEditRejection`); it does not cover topics.
- **Differs:** nothing handled this answer for a topic.

### Constitution check

One run, completed, two possible findings about one point: a rename that keeps failing for another reason is asked again every 30 minutes without a cap.

- **No Unbounded Loops.** True, and it was so before. The request rides on the existing pass that keeps the topics of the agent in order. That pass has a fixed pace, so the rate is bounded: two requests an hour, from one machine only, and they do not pile up. A cap would leave a topic with a wrong name after the cause is repaired, for example after the bot gets the missing right. What was missing is the reason, so that somebody can repair it; that is now in the log.
- **No Unbounded Self-Action.** The case that happened ends now: one request, then the name is recorded, and a test counts it. For another failure the test holds that the next pass asks again, on purpose. This change adds no request, loop or timer; it takes requests away.

### Framework generality

The change is framework-agnostic: it handles an answer of Telegram and has no branch on claude-code, codex-cli or gemini-cli.

- **Harm:** one server asked Telegram every 30 minutes to rename the Chief of Staff topic, and logged each time that it failed: 17 times on 24 December 2026 between 14:28 and 21:22 UTC, and it would have gone on for ever. The log never said why, because the reason was thrown away.
- **Smallest change:** when Telegram answers that the topic already has this name, the rename counts as done, so the caller records the name and stops asking; any other failure is logged with its reason, without the bot token.
- **Left out on purpose:** comparing the name before asking (the own list of names can be out of date), a new state key, the words "will retry next boot" in the older warning, and the same silence of other calls.

### Summary of the change

One function reads one more answer of Telegram as done and logs the reason of every other failure. Tier 1, one runtime file. What is proven: this server knows the id of the topic but holds no record of a name given to it, which happens when a machine takes the topic over from another one; and its own list of names already shows exactly the name it asks for. What is not proven: the answer of Telegram itself, because it was thrown away. TOPIC_NOT_MODIFIED is the answer these facts point to. If it was another one, the first pass after the update logs it.

### Decision-point inventory

One: is a refused rename done or failed. It is done only if Telegram itself says that the topic has this name.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

A rename that failed for another reason is still tried again every 30 minutes without a limit, as before. Its reason is now in the log, so it can be repaired.

### 3. Level-of-abstraction fit

Simplest sound route: the function that talks to Telegram reads its answer, so all its callers gain. Comparing names in the caller would trust a list that can be out of date.

### Framework generality

The change is framework-agnostic: it handles an answer of Telegram and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority over anything. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. The answer is a fixed code of the Telegram interface. No model call is added.

### 5. Interactions

After a counted rename the caller records the name, and the next pass finds it and does not ask. A later change of the display name differs from the record and renames as before.

### 6. External surfaces

One request to Telegram less every 30 minutes. No message is sent or changed.

### 7. Multi-machine posture

Only the machine that serves the conversation renames, as before. The confirmed name is shared with the other machines by the existing path, as after any rename. No new state.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A topic that has its name is left alone, and a rename that fails says why.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; an existing one ends when Telegram confirms the name, and a test counts one request in two passes.

### Evidence pointers

tests/unit/chief-of-staff-topic.test.ts

### Seen before

- **Searched:** landed and open changes about editForumTopic, TOPIC_NOT_MODIFIED and the names of topics.
- **Found:** #3591 brings names and renames of topics to every machine; it does not look at a refused rename. An edited message that is not modified is handled already, by its own evidence for messages (`TelegramEditRejection`); it does not cover topics.
- **Differs:** nothing handled this answer for a topic.

### Constitution check

One run, completed, two possible findings about one point: a rename that keeps failing for another reason is asked again every 30 minutes without a cap.

- **No Unbounded Loops.** True, and it was so before. The request rides on the existing pass that keeps the topics of the agent in order. That pass has a fixed pace, so the rate is bounded: two requests an hour, from one machine only, and they do not pile up. A cap would leave a topic with a wrong name after the cause is repaired, for example after the bot gets the missing right. What was missing is the reason, so that somebody can repair it; that is now in the log.
- **No Unbounded Self-Action.** The case that happened ends now: one request, then the name is recorded, and a test counts it. For another failure the test holds that the next pass asks again, on purpose. This change adds no request, loop or timer; it takes requests away.

### Second-pass review

**Reviewer:** Ladder Operations, not the author (message 433caef1, code reading of head 63419e91 with its callers on 24 December 2026).

Verdict: PASS. Only status 400 with TOPIC_NOT_MODIFIED counts as done, and the token is cut out of the logged reason. Eight callers now get a yes in this case, among them the lifeline and dashboard topics, and all of them want exactly that. That the wording from Telegram is concluded and not seen stays named in the record.

## Member: A throttled session that answers has recovered

Tier 1. Runtime files: src/monitoring/RateLimitSentinel.ts; the test for a real answer moves unchanged from src/scheduler/jobModeInstructions.ts to src/scheduler/jobModeLaunch.ts. Test files: tests/unit/RateLimitSentinel.test.ts, tests/integration/rate-limit-recovery-sentinel-lifecycle.test.ts.

- **Harm removed.** After a throttle the server nudges a session until its transcript grows, else it gives up, says "Still cannot get through" and moves the session to another login with a restart. It looked for the transcript in a folder that does not exist, so it could never see a recovery. In 34 days of logs there were 3 throttles, all in December, and all 3 were given up after 6 nudges. In 2 of the 3 the usage record shows real answers of the model before that: 463 seconds after the throttle was seen (1 of the 6 nudges came later) and 148 seconds after it (4 of the 6 came later). For the third no record is left.
- **Smallest change.** A Claude session with a known id is looked up by exactly this id in every login folder, and it has recovered only when the model gave a real answer after the throttle. This is asked before each nudge too. Without an id or a file, growth decides as before.
- **Left out on purpose.** The same folder name in compaction, triage and thread resume; the guess by the newest file; the number and spacing of the nudges; and the rule that a give-up moves the session to another login.
- **How the harm was measured.** The transcripts of those days are gone. The answers come from the token record of the server: one row for each answer, with time, model and output tokens, without the placeholder rows of errors. One session is tied to its topic by its prompts. The other is tied by its error row 35 seconds before the throttle was seen, and by its id, under which the server resumed the session after the give-up.
- **What the owner saw.** The notices of these cases lie in the store for quiet notices, and the message history of those minutes does not have them. So the cost was mostly the nudges and the restarts, less the wrong text. After the restart 2 of the 3 sessions ended once more during startup.
- **What is an answer.** An assistant record with the name of a model, with token usage, without an error flag, and with a time after the throttle was seen. An answer from before does not count, nor does the placeholder that Claude Code writes for an error.
- **An answer to something else.** If the session answers a message of the owner and not the nudge, that counts too. It is right: the service answers again.
- **A new sentence in the log.** With a known file a give-up now says "no model reply" and no longer "no jsonl growth". Nothing in src reads this text.
- **An older test changed.** One integration case let the file grow by 500 letters and called that recovered. It now writes a real answer. The other cases of this sentinel were read: they use no id, another engine, or an id without a file, and keep the old measure; one holds that growth of a sibling does not count.
- **Why the test for an answer moved.** The job module that had it loads about 200 further modules. Its small launch part loads none. The old place still exports it, so its users do not change.
- **Limit.** The last 512 KB of the file are read. A single line longer than that, written after the answer, would hide it until the next answer; the cost is one more nudge.
- **Cost.** One look into the home folder and one read of at most 512 KB before and after each nudge, so at most 12 per throttle. There were 3 throttles in 34 days.
- **Multi-machine posture.** Machine-local on purpose, as before: the transcript lies on the disk of the machine that runs the session, and only that machine can type into its terminal. machine-local-justification: hardware-bound-resource.
- **External surfaces.** The notices are the same texts. They come at the right time.
- **How old the harm is.** Three cases in 34 days, all on 6 and 7 December, none in the last seven days. The change stands on the test that fails on the code of today, not on a fresh count.
- **If the stored session id were old** and its file still there, no answer would ever be seen in it, and the watch would end after six reminders, where before the growth of another file could have ended it. The id is kept current by the session itself: its own hooks report the id with every turn and tool call, a new id replaces the old one, and a helper process can no longer replace it (#4922, already in this base). On 24 December 18 of 18 running sessions had an id that leads to a transcript. In the case of 7 December the stored id was wrong; #4922 closed that way.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** landed and open changes about this sentinel, and the logs, notices and usage records of the last 34 days.
- **Found:** the exact lookup by id came earlier, but in the wrong folder, so it never took effect here. In one of the two cases the server also had a wrong id for the session; that was repaired by #4922 on 21 December. On 24 December the stored id of 18 of 18 running sessions led to a transcript.
- **Differs:** growth is no proof when the file is known, because the nudge itself makes it grow. The test for a real answer exists in the job module and is used as it is.

### Constitution check

One run, completed, one possible finding.

- **Rule 4: Structure Decides Alone Only on an Exact Match.** The finding is that one answer of the model ends the recovery by a mechanical test, although a session can answer once and then hang. That is true and is named under Under-block. The mechanical test is not new: until now any growth of the file ended the recovery, also the growth by the server's own nudge. This change makes the test stricter and lets it end nothing more than before where the file is known. The question here is a narrow one, whether the service answers again, and one answer is the direct proof of that. Whether the session then hangs is another question, which the silence and stall checks ask independently. A judgment by a model would need the very service that is failing.

### Framework generality

The question for a real answer is asked for Claude Code sessions only. codex-cli and gemini-cli sessions keep their own lookup and the measure of growth, unchanged, and their tests stay.

- **Harm:** after a throttle the server nudges a session until its transcript grows, else it gives up, says "Still cannot get through" and moves the session to another login with a restart. It looked for the transcript in a folder that does not exist, so it could never see a recovery. In 34 days of logs there were 3 throttles, all in December, and all 3 were given up after 6 nudges. In 2 of the 3 the usage record shows real answers of the model before that: 463 seconds after the throttle was seen (1 of the 6 nudges came later) and 148 seconds after it (4 of the 6 came later). For the third no record is left.
- **Smallest change:** a Claude session with a known id is looked up by exactly this id in every login folder, and it has recovered only when the model gave a real answer after the throttle. This is asked before each nudge too. Without an id or a file, growth decides as before.
- **Left out on purpose:** the same folder name in compaction, triage and thread resume; the guess by the newest file; the number and spacing of the nudges; and the rule that a give-up moves the session to another login.

### Summary of the change

One question, "did the model answer since the throttle", asked before a nudge and after it. Tier 1. One runtime file changes; one function moves between two others.

### Decision-point inventory

One: whether a throttled session has recovered. For a Claude session with a known file, an answer of the model decides and no longer growth. In all other cases nothing changes.

### 1. Over-block

Nothing is blocked. A session that is at work is no longer nudged, given up or restarted.

### 2. Under-block

A session that answers once and then hangs counts as recovered. The silence and stall checks look at it independently, and a new throttle is reported anew.

### 3. Level-of-abstraction fit

Simplest sound route: the helpers for login folders, folder name, safe ids and a real answer exist and are used. No new helper module is written.

### Framework generality

The question for a real answer is asked for Claude Code sessions only. codex-cli and gemini-cli sessions keep their own lookup and the measure of growth, unchanged, and their tests stay.

### 4. Signal and authority

Mechanical state, without a judgment by text. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is added. No model call is added.

### 5. Interactions

A give-up still moves the session to another login; it now happens only if no answer came. While a recovery runs, the session is protected from the cleanup of idle sessions; this protection ends earlier when the session is at work again.

### 6. External surfaces

None new. The texts of the notices are unchanged.

### 7. Multi-machine posture

Machine-local on purpose, as before: the transcript lies on the disk of the machine that runs the session, and only that machine can type into its terminal. machine-local-justification: hardware-bound-resource.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A throttle ends when the model answers, and not when the server hears its own voice.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer, retry or message.

### Evidence pointers

tests/unit/RateLimitSentinel.test.ts, tests/integration/rate-limit-recovery-sentinel-lifecycle.test.ts

### Seen before

- **Searched:** landed and open changes about this sentinel, and the logs, notices and usage records of the last 34 days.
- **Found:** the exact lookup by id came earlier, but in the wrong folder, so it never took effect here. In one of the two cases the server also had a wrong id for the session; that was repaired by #4922 on 21 December. On 24 December the stored id of 18 of 18 running sessions led to a transcript.
- **Differs:** growth is no proof when the file is known, because the nudge itself makes it grow. The test for a real answer exists in the job module and is used as it is.

### Constitution check

One run, completed, one possible finding.

- **Rule 4: Structure Decides Alone Only on an Exact Match.** The finding is that one answer of the model ends the recovery by a mechanical test, although a session can answer once and then hang. That is true and is named under Under-block. The mechanical test is not new: until now any growth of the file ended the recovery, also the growth by the server's own nudge. This change makes the test stricter and lets it end nothing more than before where the file is known. The question here is a narrow one, whether the service answers again, and one answer is the direct proof of that. Whether the session then hangs is another question, which the silence and stall checks ask independently. A judgment by a model would need the very service that is failing.

### Second-pass review

**Reviewer:** Ladder Operations, not the author (message 6adc55e0, code reading of head b9949303 with the unchanged cases of the seven test files that use it, 24 December 2026).

Verdict: PASS. One change. That one real reply ends the watch is right, because a limit that comes back is reported anew. Three points were to be named, and are: what an old session id would do and how the id is kept current, how old the counted harm is, and one paragraph in the overview of the specification. The head sealed here differs from the one read only in that paragraph.

The first run with the repair failed in two cases of the framework name ratchet, because the new line named an engine directly. The reviewer named the cause (message ed94e915). The line now uses the constant of the project; the baseline is not raised, and nothing else differs.

After the green run one word was changed in the specification: five older lines called it a deferral when one watcher gives way to the other; they now say yielding, because the package check reads the first word as work put off without a record. The header of that specification also names its guiding principle now, Verify the State, Not Its Symbol, as every changed one must. Source and tests are byte for byte those of the green run.
