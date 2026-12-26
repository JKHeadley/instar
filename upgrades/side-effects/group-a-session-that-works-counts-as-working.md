# Side-Effects Review — Group: a working session is seen as working, and an ordinary message is no request to pause

**Version / slug:** `group-a-session-that-works-counts-as-working`

**Change class:** correction — corrects: observed: running Codex sessions wrote their record under the folder of their account, while the check whether a session is still working looked only in the default folder, so it always answered no; on 15 December 2026 an overloaded check guessed that an ordinary Slack message was a request to pause; the session stopped and the message never reached the agent; two agents on one WhatsApp number answered the automated notices of each other with more notices, 687 on 9 and 10 December 2026 and about 30 in one chat on 10 December; on 2026-12-25 a test machine refused the release its leading machine was being started on, and no test ran for 52 seconds after that one was ready — surface: SessionManager.isTranscriptRecentlyActive and the pause confirmation in Slack and automated notices in WhatsApp and the exact-version install of a test machine

1. **Harm, one per member:** (1) Before the server closes a session that has run too long, it looks whether the session still writes its record. For Codex it looked only in the default folder, so the answer was always no. Seen on 25 December 2026 with the running sessions; no wrong closing is known. (2) An overloaded check guessed that an ordinary Slack message was a request to pause. The session stopped working on the task and the message never reached the agent. Seen on 15 December 2026. (3) Two agents linked to one WhatsApp number answered the automated notices of each other with more notices: 687 on 9 and 10 December 2026, about 30 of them in one shared chat. (4) A test machine takes only the version that its leading machine says it runs, so during an installation it waits until that one is up again and only then begins its own. Measured on 25 December 2026: 52 seconds after the leading machine was ready, in which no test ran.
2. **Smallest change:** (1) For Codex the check and the idle clock use the search that already exists: it knows the folder of the account and opens at most three days. (2) Slack uses the same pause decision as Telegram: only an exact pause word interrupts the session by itself. (3) A message that is word for word one of the two automated notices starts no clock, gets no reaction and is not passed to the agent. (4) The call that installs one named release on a test machine may say that it comes ahead of the leading machine. Then a version newer than the installed one and newer than what the leading machine last said is accepted.
3. **Left out:** (1) Claude Code and the other programs, the time limits, the rule when a session is closed, and the check at a stand-down. (2) the emergency stop, the wording of the confirmation and the way an ordinary message reaches the agent. (3) the first notice about a silent agent, the words of the owner, all commands, and the check of who may write. (4) Everything else on this route: only calls from the machine itself, one named release, and without the new word the same refusal as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The check whether a Codex session still works looks in the folder of its account | group-a-session-that-works-counts-as-working.md | upgrades/side-effects/a-session-that-works-counts-as-working.eli16.md |
| An ordinary Slack message reaches the agent even when the check guesses a pause | group-a-session-that-works-counts-as-working.md | upgrades/side-effects/a-session-that-works-counts-as-working.eli16.md |
| An automated notice in WhatsApp starts no clock at another agent on the same number | group-a-session-that-works-counts-as-working.md | upgrades/side-effects/a-session-that-works-counts-as-working.eli16.md |
| An installer on the machine may say that it comes ahead of the leading one; then a newer version is accepted, never an older one | group-a-session-that-works-counts-as-working.md | upgrades/side-effects/a-session-that-works-counts-as-working.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A request to pause in other words, such as "could you hold on", no longer pauses the session by itself; the agent receives it as a message. An owner who sends exactly the words of a notice and nothing else gets no answer to that one message.
2. **Under-block:** A Codex session that writes without end is kept past its limit until it goes quiet, as for Claude Code. An exact pause word still pauses at once, also when it was meant otherwise. Ordinary messages of one agent still count at the other as messages of the owner, and an agent with an older version still starts its clock. The first real installation that uses the new word stays to be read.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The idle clock can only start later through a real time, never earlier. The stop and the ordinary delivery keep their branches; Slack and Telegram now ask the same decision. The clocks, the commands and the consent of new contacts are not changed. Without the new word the route answers as before.
6. **External surfaces:** none; fewer pause confirmations in Slack; no route, setting or stored data; fewer automated messages in WhatsApp; no route, setting or stored data; One optional word in one call of the machine itself..
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The version rule of a test machine looks at no program that runs a session. The check whether a session still works changes for codex-cli only; claude-code, gemini-cli and the other programs keep their search. Slack and WhatsApp are the same for every program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The working session: without the repair exactly the four planned of ten cases fail; with it all 2755 cases of the 154 named files pass (2304 unit, 254 integration, 197 end to end); three empty placeholders of main hold no test.
- The guessed pause: without the repair exactly the two planned of the 61 cases of the two test files fail; with it, joined with main, all 1402 cases of the 65 named files pass (1091 unit, 281 integration, 30 end to end), none skipped.
- The two agents: without the repair exactly the three planned of five cases fail; with it all 664 cases of the 25 named files pass (351 unit, 44 integration, 269 end to end), none skipped.
- The release ahead of the leading machine: without the repair exactly the two planned of the 21 cases of the test file fail; with it, joined with main, all 657 cases of the 33 named files pass (605 unit, 44 integration, 8 end to end), none skipped.

## 6b. Operator-surface quality

No new button, page or text. A pause is confirmed only after an exact pause word.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. One loop of automated notices between two agents ends.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all four runs completed; every point is answered in the member's record: one for the working session, with one possible point that is answered in its record, one for the guessed pause, with three possible points that are answered in its record, one for the two agents, with five possible points that are answered in its text, one for the release ahead of the leading machine, four possible points that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A working Codex session is seen as working

- **Harm:** before the server closes a session that has run too long, it looks whether the session still writes its record. For Codex it looked only in the default folder. Our Codex sessions write under the folder of their account, so the answer was always no, and only the screen and the running programs protected a working session. Each such search also opened every day folder and held the server.
- **Smallest change:** for Codex the check and the idle clock use the search that already exists: it knows the folder of the account and opens at most three days.
- **Left out on purpose:** Claude Code and the other programs, the time limits, the rule when a session is closed, and the check at a stand-down, where a missing record means wait.

### Summary of the change

For codex-cli, isTranscriptRecentlyActive and transcriptMtimeMs use codexRolloutPathForSession with the bounded lookup. The drain reader is unchanged on purpose: there an unreadable record means wait. Tier 1.

### Decision-point inventory

One: the age gate now has the evidence for Codex that it already had for Claude Code. The rule itself does not change, and the evidence can only keep a session.

### 1. Over-block

None.

### 2. Under-block

A Codex session that writes without end is kept past its limit until it goes quiet, as for Claude Code.

### 3. Level-of-abstraction fit

Simplest sound route: the two readers of the record, below the rule that decides.

### Framework generality

Only codex-cli changes. claude-code, gemini-cli and the others go the same way as before.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

S1052 changes another place of the same file; both join cleanly. The idle clock can only start later through a real time, never earlier.

### 6. External surfaces

None.

### 7. Multi-machine posture

Each machine looks at its own sessions, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The check looks where the session writes. On 25 December 2026 every running Codex session that was looked at had its record under the folder of an account, none in the default folder. The searches that found nothing opened folders 138,700 times in 96 minutes, about 28 seconds an hour. The new way asks the terminal program once for each check, about 6 milliseconds instead of about 14, so about half goes away, not all. No session was found that had been closed wrongly in the last seven days.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored.

### Evidence pointers

tests/unit/session-manager-codex-account-home.test.ts, tests/unit/session-manager-transcript-config-home.test.ts. On 25 December 2026 every running Codex session that was looked at had its record under the folder of an account, none in the default folder. The searches that found nothing opened folders 138,700 times in 96 minutes, about 28 seconds an hour. The new way asks the terminal program once for each check, about 6 milliseconds instead of about 14, so about half goes away, not all. No session was found that had been closed wrongly in the last seven days.

### Seen before

- **Searched:** all three readers of the record in this file, every other caller of the search, the rules that use the answers, what has landed on this file, and open changes.
- **Found:** the same gap was repaired for Claude Code earlier; the search for Codex under the folder of the account exists for incoming messages.
- **Differs:** other places with the same gap are not touched, because no harm is on record there.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the limit of three days shown to be right, or can it miss a working session?** It is not a new limit and it is not a window of the last three days. The search exists and is used today for incoming messages. A Codex conversation number carries the time at which it was made, and the record lies in the folder of that day; the search opens that day and the days beside it, however long ago that was. If the record is not there, the answer for this moment is no evidence, as today, and a wider search settles it in the background. Missing evidence never closes a session by itself: the screen, the running programs and the work seen lately are asked as well.

### Second-pass review

**Reviewer:** Increasing Throughput. It found the fault, named the solution and wrote the cases, so this is not an independent reading. The independent readings are those of Safe Build, the owner of the file, and Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The age gate closes only when the screen is idle, no program runs, the record is quiet and no work was seen lately. The change can only turn quiet into not quiet, so it can only keep a session.
2. The idle clock takes a stored start only if the record was not written after it. A real time can only refute the stored start; then the clock starts now, which is later.
3. The check at a stand-down is not changed. There a record that cannot be read means wait, and a readable quiet one means close; reading it for Codex would close sooner.
4. When the search finds nothing there is no second search in the default folder.
5. A session without a saved number asks the terminal program nothing.
6. The other callers of the search, which use it without the limit, are untouched.

After this reading and after the test runs only two comments were changed, one in src/core/SessionManager.ts and one in the test file: a count was taken out. No line of code differs from the tested head 0e5f5985.

Tier 1. Runtime file: src/core/SessionManager.ts. Test file: tests/unit/session-manager-codex-account-home.test.ts, tests/unit/session-manager-transcript-config-home.test.ts.

- **Harm removed.** Before the server closes a session that has run too long, it looks whether the session still writes its record. For Codex it looked only in the default folder. Our Codex sessions write under the folder of their account, so the answer was always no, and only the screen and the running programs protected a working session. Each such search also opened every day folder and held the server.
- **Smallest change.** For Codex the check and the idle clock use the search that already exists: it knows the folder of the account and opens at most three days.
- **Left out on purpose.** Claude Code and the other programs, the time limits, the rule when a session is closed, and the check at a stand-down, where a missing record means wait.
- **Over-block and under-block.** A Codex session that still writes its record now stays open past its time limit, as a Claude Code session already does.
- **Failure.** If the folder cannot be learned or the record is missing, the answer is no evidence, as before.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks at its own sessions, as before.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** all three readers of the record in this file, every other caller of the search, the rules that use the answers, what has landed on this file, and open changes.
- **Found:** the same gap was repaired for Claude Code earlier; the search for Codex under the folder of the account exists for incoming messages.
- **Differs:** other places with the same gap are not touched, because no harm is on record there.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the limit of three days shown to be right, or can it miss a working session?** It is not a new limit and it is not a window of the last three days. The search exists and is used today for incoming messages. A Codex conversation number carries the time at which it was made, and the record lies in the folder of that day; the search opens that day and the days beside it, however long ago that was. If the record is not there, the answer for this moment is no evidence, as today, and a wider search settles it in the background. Missing evidence never closes a session by itself: the screen, the running programs and the work seen lately are asked as well.

### Framework generality

Only codex-cli changes. claude-code, gemini-cli and the others go the same way as before.

## Member: A guess is no pause

- **Harm:** On 15 December 2026 an overloaded check guessed that an ordinary message was a request to pause. The session stopped working on the task and the message never reached the agent.
- **Smallest change:** Use the same pause decision for Slack and Telegram. Only an exact pause word can interrupt the session automatically.
- **Left out on purpose:** The emergency stop, the wording of the confirmation and the way an ordinary message reaches the agent stay the same.

### Summary of the change

The Slack onMessage handler in startServer calls sentinel.decideInboundDisposition(message.content) in place of sentinel.classify. The kill and pause decisions use the existing branches. Other results continue to slackRouteAndDispatch. The new test inspects the source.

### Decision-point inventory

An exact pause word can interrupt the session. A possible request in ordinary conversation goes to the agent.

### 1. Over-block

An exact pause word sent on its own still counts as a command even if the sender meant to discuss that word.

### 2. Under-block

A request such as "could you hold on" reaches the agent without stopping the session automatically.

### 3. Level-of-abstraction fit

Simplest sound route: The shared check already distinguishes a direct command from a guess. Slack now uses its answer before interrupting work.

### Framework generality

The decision happens before the message reaches the program running the conversation. The same rule applies whichever program is in use.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The emergency stop still follows its own rule. Slack still uses the conversation to find the session that should pause.

### 6. External surfaces

The person received a pause confirmation in Slack without asking for a pause.

### 7. Multi-machine posture

The machine receiving the Slack message makes the decision. The change adds no requests to other machines.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An uncertain guess no longer takes a Slack message away from the agent. The report of 15 December described a pause confirmation in place of a reply to an ordinary message. The check was overloaded at the time.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no timer, retry or automatic follow-up.

### Evidence pointers

tests/integration/operator-channel-sacred-wiring.test.ts, tests/integration/recommended-services-setup.test.ts. The report of 15 December described a pause confirmation in place of a reply to an ordinary message. The check was overloaded at the time.

### Seen before

- **Searched:** I checked how both channels handle a possible pause and what happens when the check cannot decide.
- **Found:** Slack acted on the first guess. Telegram already asked whether that guess was reliable enough to interrupt the session.
- **Differs:** Both channels now use the same decision. A guess alone sends the message on to the agent.

### Constitution check

One completed run, 112 standards, three possible points, answered here; the code stays.

- **Was the fault reproduced on the way through Slack?** No, and the record says so. The place lies inside the start of the server, so the new case reads that the shared decision is asked and its answer used. The decision itself has cases for exact words, guesses and a failing check. The same way has been in use for Telegram. After the installation one look at the log of a running Slack connection is owed.
- **Does an exact pause word without a running session still get no answer?** Yes, as before. It is named as a limit in the record. It is a different fault from the one reported, with a repair of its own, and this change makes it neither better nor worse.
- **Who in a team may pause a session?** This change does not decide that and widens nothing. A pause that was possible before is possible still, and fewer messages count as one. Who may write in the channel is decided before this place.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at 24ec0d12. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. A guessed pause goes on to the session as an ordinary message. Only an exact pause word is taken, as in both Telegram places.
2. The emergency stop is decided as before. If the check itself fails, the message is delivered, as before.
3. The new case reads the source, because the place lies inside the start of the server. The function that decides has cases of its own.
4. Unchanged, for the record: Slack gives neither a conversation number nor a message key to the check, and an exact pause word without a running session is taken without an answer.
5. After the first package a joined run showed an older case that looked for the removed line as text. Ladder Operations found it and named the one line to change. Only that test line is new; the program is the one that was read.

Tier 1. Runtime file: src/commands/server.ts. Test file: tests/integration/operator-channel-sacred-wiring.test.ts, tests/integration/recommended-services-setup.test.ts.

- **Harm removed.** On 15 December 2026 an overloaded check guessed that an ordinary message was a request to pause. The session stopped working on the task and the message never reached the agent.
- **Smallest change.** Use the same pause decision for Slack and Telegram. Only an exact pause word can interrupt the session automatically.
- **Left out on purpose.** The emergency stop, the wording of the confirmation and the way an ordinary message reaches the agent stay the same.
- **Over-block and under-block.** An exact pause word is still taken without an answer when there is no running session.
- **Failure.** If the check itself fails, the message continues to the agent as before.
- **Does the server wait?** The server uses the existing check without adding another round of review.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine receiving the Slack message makes the decision. The change adds no requests to other machines.
- **External surfaces.** The person received a pause confirmation in Slack without asking for a pause.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I checked how both channels handle a possible pause and what happens when the check cannot decide.
- **Found:** Slack acted on the first guess. Telegram already asked whether that guess was reliable enough to interrupt the session.
- **Differs:** Both channels now use the same decision. A guess alone sends the message on to the agent.

### Constitution check

One completed run, 112 standards, three possible points, answered here; the code stays.

- **Was the fault reproduced on the way through Slack?** No, and the record says so. The place lies inside the start of the server, so the new case reads that the shared decision is asked and its answer used. The decision itself has cases for exact words, guesses and a failing check. The same way has been in use for Telegram. After the installation one look at the log of a running Slack connection is owed.
- **Does an exact pause word without a running session still get no answer?** Yes, as before. It is named as a limit in the record. It is a different fault from the one reported, with a repair of its own, and this change makes it neither better nor worse.
- **Who in a team may pause a session?** This change does not decide that and widens nothing. A pause that was possible before is possible still, and fewer messages count as one. Who may write in the channel is decided before this place.

### Framework generality

The decision happens before the message reaches the program running the conversation. The same rule applies whichever program is in use.

## Member: Two agents do not set off each other

- **Harm:** on 9 and 10 December 2026 two agents linked to one WhatsApp number sent 687 automated notices, about 30 of them into one shared chat on 10 December. The notice "No response after 5 minutes" of one reached the other like a message of the owner. It started a clock there, and five minutes later the other sent a notice of its own.
- **Smallest change:** a message that is word for word one of the two automated notices goes no further: it starts no clock, gets no reaction and is not passed to the agent.
- **Left out on purpose:** the first notice about a silent agent, the words of the owner, also when they quote a notice, all commands, the check of who may write, and the ordinary messages of one agent, which still count at the other as if the owner had written them.

### Summary of the change

WhatsAppAdapter compares an incoming text with STALL_NOTICE, a pattern closed at both ends with the words of handleStallEvent. In a direct chat it returns after the message is logged and before reactions, commands, clock and session. In a group it returns once the group rules would let the message through, before the log line. The checks for rate, strangers and consent stand before it. Tier 1.

### Decision-point inventory

One: an incoming text that is exactly an automated notice is not passed on. It is a comparison with words this program writes itself, not a judgment about people.

### 1. Over-block

An owner who sends exactly the words of a notice and nothing else gets no answer to that one message.

### 2. Under-block

Ordinary messages of one agent still count at the other as messages of the owner. An agent with an older version still starts its clock.

### 3. Level-of-abstraction fit

Simplest sound route: the place where an incoming message is accepted, because clock, reaction and session all follow from there.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The clocks, the commands and the consent of new contacts are not changed. The part that receives from WhatsApp still leaves out what this agent has sent itself.

### 6. External surfaces

Fewer automated messages in WhatsApp. No route, no setting and no stored data.

### 7. Multi-machine posture

Every agent decides for itself what it has received. Each of the two agents needs this version; an older one still sends and hears notices as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

In the trial with two real adapters and a stand-in line, one silent agent gives one notice. The first look at a real shared chat is still to come. On 25 December 2026, outside the test runner, with two real adapters and a stand-in for the line between them: after one message, 12 notices in an hour before and one now.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The loop is ended at its cause: between two agents of this version a notice starts no clock, so it can not cause the next one. An older agent on the same number still can.

### Evidence pointers

tests/unit/whatsapp-two-agents-one-number.test.ts. On 25 December 2026, outside the test runner, with two real adapters and a stand-in for the line between them: after one message, 12 notices in an hour before and one now.

### Seen before

- **Searched:** the WhatsApp part, the part that keeps the clocks, all automated texts, three reports about the same chat, open changes and changes not yet landed.
- **Found:** each agent already leaves out what it has sent itself. What another agent sent is not known to it.
- **Differs:** no earlier change looks at the text of a notice.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, five possible points, answered here; the code stays.

An earlier run on the same day changed the text: the conclusion now says what the trial has shown and that the first look at a real shared chat is still to come.

- **The Operator Channel Is Sacred; Structure Decides Alone Only on an Exact Match; Signal vs. Authority.** The three ask the same: may a text alone decide that a message is not passed on? It is an exact match, closed at both ends, with words this program writes itself, several lines long with a session name or a command in them. Nobody types that by accident. An owner who copies exactly such a notice and sends it without one word of their own gets no answer to that one message; with one word beside it the message goes through, and a case holds that. The other side weighs more: without the change several hundred notices went into the chat of the owner in two days, which buries their real messages. Who sent a message can not be read from it, because both agents use the number of the owner.
- **Truthful Provenance.** Right, and older than this change: ordinary messages of one agent count at the other as messages of the owner. The record names it as left out. It needs a mark in the message or knowledge of the other agent, which is a change of its own.
- **Live-User-Channel Proof Before Done.** A live try would write into the chat of a real person every five minutes. The adapters and the clocks in the test are the real ones, and the first look at a real shared chat is still to come. The conclusion says so.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change. Increasing Throughput, which gave the start, read it too.

**Verdict:** pass on the code, by reading, on 25 December 2026.

1. Keeping the notice from the agent is right. Nobody waits for an answer to it, and every answer starts the clock of the other again.
2. The pattern has the same words as handleStallEvent and is closed at both ends, so a quote or an added word goes through. The notices are sent without the name of the agent in front, so the pattern meets them.
3. In a direct chat the notice is in the log before it is dropped, in a group it is not.
4. Whoever changes the words of a notice must change the pattern; the test with the real adapters goes red then.

Tier 1. Runtime file: src/messaging/WhatsAppAdapter.ts. Test file: tests/unit/whatsapp-two-agents-one-number.test.ts.

- **Harm removed.** On 9 and 10 December 2026 two agents linked to one WhatsApp number sent 687 automated notices, about 30 of them into one shared chat on 10 December. The notice "No response after 5 minutes" of one reached the other like a message of the owner. It started a clock there, and five minutes later the other sent a notice of its own.
- **Smallest change.** A message that is word for word one of the two automated notices goes no further: it starts no clock, gets no reaction and is not passed to the agent.
- **Left out on purpose.** The first notice about a silent agent, the words of the owner, also when they quote a notice, all commands, the check of who may write, and the ordinary messages of one agent, which still count at the other as if the owner had written them.
- **Over-block and under-block.** Only a text that is word for word one of the notices is dropped, also if the owner sends exactly that and nothing else.
- **Failure.** If the words of a notice are changed one day and the pattern is not, the old behaviour returns. The test with the real adapters goes red then.
- **Does the server wait?** None. One comparison per message.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every agent decides for itself what it has received. Each of the two agents needs this version; an older one still sends and hears notices as before.
- **External surfaces.** Fewer automated messages in WhatsApp. No route, no setting and no stored data.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the WhatsApp part, the part that keeps the clocks, all automated texts, three reports about the same chat, open changes and changes not yet landed.
- **Found:** each agent already leaves out what it has sent itself. What another agent sent is not known to it.
- **Differs:** no earlier change looks at the text of a notice.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, five possible points, answered here; the code stays.

An earlier run on the same day changed the text: the conclusion now says what the trial has shown and that the first look at a real shared chat is still to come.

- **The Operator Channel Is Sacred; Structure Decides Alone Only on an Exact Match; Signal vs. Authority.** The three ask the same: may a text alone decide that a message is not passed on? It is an exact match, closed at both ends, with words this program writes itself, several lines long with a session name or a command in them. Nobody types that by accident. An owner who copies exactly such a notice and sends it without one word of their own gets no answer to that one message; with one word beside it the message goes through, and a case holds that. The other side weighs more: without the change several hundred notices went into the chat of the owner in two days, which buries their real messages. Who sent a message can not be read from it, because both agents use the number of the owner.
- **Truthful Provenance.** Right, and older than this change: ordinary messages of one agent count at the other as messages of the owner. The record names it as left out. It needs a mark in the message or knowledge of the other agent, which is a change of its own.
- **Live-User-Channel Proof Before Done.** A live try would write into the chat of a real person every five minutes. The adapters and the clocks in the test are the real ones, and the first look at a real shared chat is still to come. The conclusion says so.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: A test machine can take the new release at the same time as its leading machine

- **Harm removed.** A test machine takes only the version that its leading machine says it runs. During an installation it therefore waits until the leading one is up again, and only then begins its own. Measured on 25 December 2026: 52 seconds after the leading machine was ready, in which no test ran, at every installation.
- **Smallest change.** The call that installs one named release on a test machine may say that it comes ahead of the leading machine. Then a newer version is accepted, newer than the installed one and newer than what the leading machine last said.
- **Left out on purpose.** Everything else on this route: only calls from the machine itself, one named release, and without the new word the same refusal as before.

### Over-block and under-block

none known. A caller on the machine itself could name a newer release that the leading machine never takes. The machine then stays out of the line until both run the same version, as it does today with any difference, and the leading machine shows it. The route does not check that the leading machine has really been stopped; it relies on the installer that says so. The call belongs after the old leading server has really stopped: while that one still speaks, the test machine counts as different, and after three reports its repair would begin.

### Failure modes

While the leading machine is stopped, nothing pulls the test machine back: its repair acts only after three fresh reports from the same leading machine, and a stopped one sends none. If the leading machine comes back on the OLD version because its own start failed, the test machine follows it down after about three reports. That is right, the two must match, and an installer will see it when it undoes an installation. If the installed version cannot be read, the call is refused as before.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, n/a. No loop, timer or retry; one call installs one named release, as before.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

This is about a test machine and its leading one. Tests are not handed out before the leading machine is up again, so none runs on two different versions.

### Team posture

There is no new permission.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the exact-version install, the repair of version differences between test machines, and open changes that touch the same route.
- **Found:** the route and its rule exist since the repair of version differences was built.
- **Differs:** that work brings a machine back to the version of its leading one. This is the planned case, where both change together.

### Constitutional review

One run on this record on 25 December 2026, completed, four possible findings.

- **Verify the State, Not Its Symbol (the caller only says that the leading machine is being updated).** True, and named as a limit. The route cannot see it better: a stopped machine answers nothing, and that is the very moment the call is for. What it can check, it does: the call comes from the machine itself, the version is a named release, and it is newer than both known versions. If the word was wrong, the machine counts as different, gets no tests, and its existing repair brings it back to the version of its leading machine.
- **Judgment Within Floors (why only newer).** The harm of the other direction is real: an old call that is repeated would take a test machine back. A planned way back needs no new door. The leading machine goes back first, and the test machine follows it by the repair that exists.
- **Simplest Robust Route.** One condition on a route that exists. Weighed against it: handing out the leading machine's next version before its restart (a new message between machines), and installing by hand past the route (loses its lock and its checks). Both are more.
- **An Instar Agent Always Serves a Team (who may call it).** The same as before: the route takes only calls from the machine itself with the agent's own access key. No person and no role gains or loses anything.

### Second-pass review

**Reviewer:** Ladder Operations, which did not write the change (note 590bdd84)

Read at 68e4676b on 25 December 2026: pass, by reading. The two planned failures on the old code are accepted.

1. Could the test machine's own repair pull it back while the leading machine is down? No. The repair acts on a difference only after three accepted reports of the same leading machine with rising times. They are kept in memory, so after its restart the test machine starts at none, and a stopped leading machine sends none.
2. If the leading machine comes back on the old version because its own start failed, the test machine follows it down after about three reports. That is right, the two must match. The sentence was added to the record on this reading.
3. One condition for the use, not for the code: the call goes out only after the old leading server has really stopped. It was added to the record on this reading.

### Framework generality

The change is framework-agnostic: it is about installing releases and has no branch on claude-code, codex-cli or gemini-cli.
