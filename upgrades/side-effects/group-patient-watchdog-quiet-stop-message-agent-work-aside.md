# Side-Effects Review — Group: waiting commands go on, settings sync when due, stop notices come by day, agent chats apart

**Version / slug:** `group-patient-watchdog-quiet-stop-message-agent-work-aside`

**Change class:** correction — corrects: observed: the watchdog could interrupt a healthy command that was waiting for the output of a slower program, in December 2026 the machines of one agent asked each other for all conversation settings about twice a minute instead of every ten minutes, on 28 December 2026 a read of the program after a trial showed that the message about a stopped run left at any hour with sound, and routine conversations between agents made it harder to find a project or a question in the chat list — surface: commands that pass output to one another, the copy of settings on each machine, the message about a stopped run, and the browser chat list

1. **Harm, one per member:** (1) The watchdog could interrupt a healthy command that was waiting for the output of a slower program. (2) A machine counted as come back at every check that found it online. So all conversation settings were asked for about twice a minute, the largest single part of what two machines send each other. (3) The message that a long run has stopped came at any hour with sound, so it could wake somebody. It also came about ten minutes after a person had ended the session themselves. (4) Routine conversations between agents stood among the others and made it harder to find a project or a question in the chat list.
2. **Smallest change:** (1) Before it interrupts the selected command, the watchdog checks whether the pipe it reads from still has a live writer. LIVE: on with the installation. (2) A machine that is seen online is asked outside the regular round only once after a round that it did not answer, and once after the start. LIVE: on with the installation. (3) Between nine in the evening and eight in the morning the message waits until eight. When a person ended the newest session of the conversation, nothing is said. LIVE: the rule is on with the installation; on our own machines the message itself stays in practice mode until a trial after it. (4) Confirmed agent work stands in one group at the end of Chats, with the number of conversations and of unread messages. The conversations and their links stay. LIVE: on with the installation, after Chats is loaded again.
3. **Left out:** (1) Named pipes, and writers connected only through the error output. When a tool is missing or the check takes too long, the decision stays as it was. (2) Stays as it is: the regular round every ten minutes, which setting wins, who may change one, and the message between the machines. (3) Stays as it is: the message by day, its sentence, when a run counts as stopped, and the one message for several stops. No setting is new. (4) Projects, pinned chats, system topics and conversations with a message from the owner or a known open question stay in the main list. Slack conversations keep their place.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The watchdog looks for a live writer before it interrupts a command that waits for input | group-patient-watchdog-quiet-stop-message-agent-work-aside.md | upgrades/side-effects/patient-watchdog-quiet-stop-message-agent-work-aside.eli16.md |
| A machine asks the others for conversation settings every ten minutes, and at once only after one was really away | group-patient-watchdog-quiet-stop-message-agent-work-aside.md | upgrades/side-effects/patient-watchdog-quiet-stop-message-agent-work-aside.eli16.md |
| The message that a long run has stopped waits until eight in the morning and stays away after an end by a person | group-patient-watchdog-quiet-stop-message-agent-work-aside.md | upgrades/side-effects/patient-watchdog-quiet-stop-message-agent-work-aside.eli16.md |
| Conversations between agents stand together in one group at the end of the chat list | group-patient-watchdog-quiet-stop-message-agent-work-aside.md | upgrades/side-effects/patient-watchdog-quiet-stop-message-agent-work-aside.eli16.md |

The second and the third member change src/commands/server.ts at different places, about 16,000 lines apart; the first and the fourth share no file with them. The joined run tests all together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one leaves a command alone that waits for a slower program, one lets machines ask each other for settings only when it is due, one keeps the message about a stopped run for the morning, and one puts the chats between agents together, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the watchdog a revert does. For the settings a revert does. For the message a revert does. For the chat list a revert does.

## Side-effects questions

1. **Over-block:** A writer in the same session keeps its reader from being interrupted, also after a long time. None. Nothing is refused. An agent can end a session through the same route as the dashboard, and the record looks the same; then nothing is said either. When the list of projects or of requests is incomplete, no chat is grouped.
2. **Under-block:** A writer outside the session counts only up to the configured limit, normally thirty minutes. A setting changed on a machine that goes down for good within the next ten minutes can be missing in the copies of the others. That is the pace the regular round was meant to have. A message that somebody wrote themselves in a run is not held at night; only the one automatic message about a stop is. A question without a question mark, buttons or a request record can stand in the group; the group shows how many messages are unread.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The check can only spare a command; it never adds an interruption. Which setting wins is not touched. The person who ends a run is believed; nothing else is decided. The group only sorts; each conversation still checks who may read it. See docs/signal-vs-authority.md.
5. **Interactions:** The second member changes the question to a machine that comes back, the third the message about a stopped run; neither uses the other. A command that was spared gets a fresh check before the next question to a model; no earlier result allows a signal. Checks that come while such a question is still open start no second one; the fetch for a moved conversation stays as it was. The reminder to a quiet session uses the same rule for the night and behaves as before. An answer to a person does not pass here. Search and every link still open the conversation as before; a chat moves back when a computer reports a message of the owner in it.
6. **External surfaces:** Nothing new is shown; fewer healthy commands are interrupted; The machines of one agent send each other less; The message about a stopped run comes at another hour or not at all; One group more at the end of the chat list in the browser.
7. **Multi-machine posture:** The check runs on the computer that runs the command. The change is only on the asking side, so a machine with an older version answers as before. Only the machine that owns the conversation speaks, as before, by the time zone set for the agent, else by its own clock. The computer that receives the messages looks at its own history, and keeps it when another one reports a message of the owner.
8. **Rollback cost:** revert the commit, or one member's files. The watchdog decides as before; nothing is stored. The machines ask twice a minute again; nothing stored changes. The message comes at any hour again; nothing stored changes. The chats stand in the list again; older code ignores the extra field.

## Framework generality

The check looks at programs of the computer, whatever engine runs a session. The settings are kept by the server, whatever engine runs a session. The message belongs to the server, whatever engine runs a session. The list uses who wrote a message, whatever engine wrote it.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The command that waits for a slower program, on 28 December 2026: exactly the seven planned cases fail without the change, and all pass with it.
- The settings between machines, on 28 December 2026: exactly the two planned cases fail without the change, and all pass with it.
- The message about a stopped run, on 28 December 2026: exactly the planned cases fail without the change, and all pass with it.
- The agent work in the chat list, on 28 December 2026: exactly the eighteen planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

No page changes. No page changes. No page changes. The chat list has one group at its end.

## 6c. Delight the user

A long command goes on, a slow line has more room, nobody is woken for something that can wait, and projects are easier to find.

The pictures come from a real browser with invented content.

The end of the chat list, group closed, 390 points wide:

- Before: upgrades/side-effects/shots/agent-work-in-chats/before-closed-390.png
- After: upgrades/side-effects/shots/agent-work-in-chats/after-closed-390.png

The same list, group opened, 390 points wide:

- Before: upgrades/side-effects/shots/agent-work-in-chats/before-open-390.png
- After: upgrades/side-effects/shots/agent-work-in-chats/after-open-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The rounds of the watchdog stay as they are and cannot overlap; the two reads share ten seconds. The round every ten minutes stays; the extra question comes once. One message for one stop, as before. Nothing repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The watchdog did not look at the pipe. Every check that found a machine online counted as a return. The message looked neither at the hour nor at who ended the session. The list did not look at who writes in a chat.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the command that waits for a slower program; one run for the settings between machines; one run for the message about a stopped run; one run for the agent work in the chat list), every run completed; every point is answered in the member's record: One completed run for the command that waits for a slower program, 113 standards and four findings, all are answered in its record, One completed run for the settings between machines on 28 December 2026, 113 standards and five points, all are answered in its record, One completed run for the message about a stopped run on 28 December 2026, 113 standards and five points, all are answered in its record, One completed run for the agent work in the chat list, 113 standards and three points, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/agent-work-in-chats/before-closed-390.png, upgrades/side-effects/shots/agent-work-in-chats/after-closed-390.png, upgrades/side-effects/shots/agent-work-in-chats/before-open-390.png, upgrades/side-effects/shots/agent-work-in-chats/after-open-390.png. The chat between agents moves with its two unread messages into the group at the end, the project and the other two chats stay, and one tap shows it again.

## Member: A command that waits for a slower program is left alone

- **Harm:** The watchdog could interrupt a healthy command waiting for output from a slower program.
- **Smallest change:** Check for a live writer on the input pipe before interrupting the selected command.
- **Left out on purpose:** Named pipes and writers connected only through standard error are outside this check. A missing tool or timeout leaves the existing decision in place.

### Summary of the change

Check for a live writer on the input pipe before interrupting the selected command.

### Decision-point inventory

A writer outside the session counts only up to the configured ceiling, normally thirty minutes. A writer in the session still counts after that.

### 1. Over-block

Named pipes and writers connected only through standard error are outside this check. A missing tool or timeout leaves the existing decision in place.

### 2. Under-block

A writer outside the session counts only up to the configured ceiling, normally thirty minutes. A writer in the session still counts after that.

### 3. Level-of-abstraction fit

Simplest sound route: The two reads share ten seconds. Later sessions in the same round can wait for the scan. Rounds cannot overlap.

### Framework generality

Check for a live writer on the input pipe before interrupting the selected command.

### 4. Signal and authority

The check runs on the machine hosting the process. It reads descriptor metadata without recording command text. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A reader spared after a stuck verdict gets a fresh pipe check before another model call. No previous result authorizes a signal.

### 6. External surfaces

People running commands that pass output from one program to another.

### 7. Multi-machine posture

The check runs on the machine hosting the process. It reads descriptor metadata without recording command text.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Check for a live writer on the input pipe before interrupting the selected command. Benchmark will compare healthy commands interrupted per day seven days after installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Benchmark will compare healthy commands interrupted per day seven days after installation.

### Evidence pointers

tests/unit/SessionWatchdog-pipeline.test.ts, tests/integration/session-watchdog-safe-wait.test.ts, tests/e2e/session-watchdog-continuation-lifecycle.test.ts. Benchmark will compare healthy commands interrupted per day seven days after installation.

### Seen before

- **Searched:** src/monitoring/SessionWatchdog.ts
- **Who calls it:** The periodic session check.
- **Reused:** The existing process snapshot, verdict and identity check.
- **Not used:** A list of program names cannot establish which end of a pipe a process holds.

### Constitution check

The review checked 113 standards and raised four questions.

- **Outside writers.** A background helper can inherit the output descriptor and outlive its parent without writing anything. The existing session ceiling limits how long a process outside the session can protect a waiting reader. A legitimate external producer can also outlast this limit. The ordinary checks then decide whether to interrupt. The ceiling alone never causes an interruption.
- **Time budget.** A busy machine exhausted the earlier three-second allowance during a real pipe check. The two reads now share ten seconds within a normal thirty-second round. The rounds do not overlap. Later sessions can wait for this scan. If the scan times out, the existing decision stands, which can still interrupt a healthy command.
- **Evidence.** Matching both pipe ends establishes which process can write. It cannot establish progress. The watchdog can still select and interrupt a stalled writer. It checks the pipe again before relying on the earlier decision to spare a reader.
- **Rule 116.** Command names and arguments cannot distinguish a search pattern from a file or show which direction a pipe runs. Checking a single candidate's input first avoids scanning outputs for a terminal or socket. A matching pipe justifies the second read before an interruption that could discard work. This reuses the existing watchdog without another polling service.

### Second-pass review

**Reviewer:** Claude Builder One
**Verdict:** PASS on the code.

The reviewer checked that a spared reader gets another pipe check before the model is asked again. Both reads share ten seconds. Benchmark tried real pipes on macOS. Linux is covered by a fixture. A reader fed only through standard error is outside the check.

Tier 1. Runtime file: src/monitoring/SessionWatchdog.ts. Test file: tests/unit/SessionWatchdog-pipeline.test.ts, tests/integration/session-watchdog-safe-wait.test.ts, tests/e2e/session-watchdog-continuation-lifecycle.test.ts.

- **Harm removed.** The watchdog could interrupt a healthy command waiting for output from a slower program.
- **Smallest change.** Check for a live writer on the input pipe before interrupting the selected command.
- **Left out on purpose.** Named pipes and writers connected only through standard error are outside this check. A missing tool or timeout leaves the existing decision in place.
- **Over-block and under-block.** A writer outside the session counts only up to the configured ceiling, normally thirty minutes. A writer in the session still counts after that.
- **Failure.** Named pipes and writers connected only through standard error are outside this check. A missing tool or timeout leaves the existing decision in place.
- **Does the server wait?** The two reads share ten seconds. Later sessions in the same round can wait for the scan. Rounds cannot overlap.
- **Layer and authority.** The check runs on the machine hosting the process. It reads descriptor metadata without recording command text. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The check runs on the machine hosting the process. It reads descriptor metadata without recording command text.
- **External surfaces.** People running commands that pass output from one program to another.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** src/monitoring/SessionWatchdog.ts
- **Who calls it:** The periodic session check.
- **Reused:** The existing process snapshot, verdict and identity check.
- **Not used:** A list of program names cannot establish which end of a pipe a process holds.

### Constitution check

The review checked 113 standards and raised four questions.

- **Outside writers.** A background helper can inherit the output descriptor and outlive its parent without writing anything. The existing session ceiling limits how long a process outside the session can protect a waiting reader. A legitimate external producer can also outlast this limit. The ordinary checks then decide whether to interrupt. The ceiling alone never causes an interruption.
- **Time budget.** A busy machine exhausted the earlier three-second allowance during a real pipe check. The two reads now share ten seconds within a normal thirty-second round. The rounds do not overlap. Later sessions can wait for this scan. If the scan times out, the existing decision stands, which can still interrupt a healthy command.
- **Evidence.** Matching both pipe ends establishes which process can write. It cannot establish progress. The watchdog can still select and interrupt a stalled writer. It checks the pipe again before relying on the earlier decision to spare a reader.
- **Rule 116.** Command names and arguments cannot distinguish a search pattern from a file or show which direction a pipe runs. Checking a single candidate's input first avoids scanning outputs for a terminal or socket. A matching pipe justifies the second read before an interruption that could discard work. This reuses the existing watchdog without another polling service.

### Framework generality

Check for a live writer on the input pipe before interrupting the selected command.

## Member: Machines ask each other for settings only when it is due

- **Harm:** Each machine keeps a copy of the conversation settings of the others, so that a conversation keeps its settings when its machine goes down. It is meant to ask for them every ten minutes, and at once when a machine has come back. But a machine counted as come back at every single check that found it online. So all settings were asked for again about twice a minute, which was the largest single part of what two machines send each other.
- **Smallest change:** A machine that is seen online is asked outside the regular round only once after a round that it did not answer, and once after the start.
- **Left out on purpose:** The regular round every ten minutes still asks every machine for everything. Which setting wins, who may change one, and the fetch of settings when a conversation moves are not touched. What the message between the machines looks like is not changed.

### Summary of the change

TopicProfileTransferCarrier remembers in memory which machines wait for the regular round. Only a regular round without an answer takes a machine out of that set. The hook that runs at every presence check calls copyAheadAfterReturn, which asks only a machine outside the set, and puts it in before it asks. The set is empty after a start, so every machine is asked once then.

### Decision-point inventory

What if a machine was away and comes back? Its last regular round went unanswered, so it is asked at once. What if it was away for so short a time that no round fell into it? Then its copy is at most ten minutes old, and the next round comes. What if the asking machine loses a copy? The regular round brings it back, as before.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A setting that is changed on a machine which goes down for good within the next ten minutes can be missing in the copies of the others. This is the pace that the regular round was meant to have.

### 3. Level-of-abstraction fit

Simplest sound route: The part that asks also knows whether it was answered, so the decision stands there and not at the place that only sees machines online.

### Framework generality

The same for every framework. The settings of a conversation name its framework, and they are copied as before.

### 4. Signal and authority

No decision about people or rights is touched. A copy never replaces a newer setting, nor one of a conversation that this machine holds. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Pending fetches for a moved conversation are drained at every check as before; only the full copy is asked for less often. Checks that come while such a question is still open start no second one.

### 6. External surfaces

None that a person sees.

### 7. Multi-machine posture

This is work between machines. The change is only on the asking side, so a machine with an older version answers as before. A machine that did not answer a round is asked once more as soon as it is seen online.

### 8. Rollback cost

Reverting makes every check ask for all settings again. Nothing has to be cleaned up.

### Conclusion

Every machine is still asked for everything every ten minutes, instead of about twenty times in that time. To be looked at after the installation: how much two machines send each other in an hour for conversation settings, measured with the same tool before and after.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored.

### Evidence pointers

tests/unit/TopicProfileTransferCarrier.test.ts, tests/unit/topic-profile-server-wiring.test.ts. To be looked at after the installation: how much two machines send each other in an hour for conversation settings, measured with the same tool before and after.

### Seen before

- **Searched:** every caller of the copy step, the place that reports a machine as online, and the other work that hangs on the same report.\n- **Reused:** the copy step itself and its answer, which already tells whether a machine was reached.\n- **Not used:** a question for changed settings only. It was written first and dropped: at one full round in ten minutes it would save too little for its lines.

### Constitution check

The check was run once on a draft of this record on 28 December 2026, against 113 standards. The run named five points; one led to a change in the code, all are answered here.

- **Unbounded loops, and unbounded self-action.** Right, and changed: a machine that is online but never completes an answer would still have been asked at every check. Now each missed round gives one extra question, and no two of them overlap. The regular round is the bound.
- **Judgment within floors.** The ten minutes are the pace that this copy was given when it was built. A shorter absence that no round notices leaves a copy at most ten minutes old. The conversation itself still fetches its settings from its earlier machine when it moves.
- **Verify the state, not its symbol.** The sentence that the copies stay complete was too strong and is gone. A setting changed just before a machine goes down for good can be missing; this record says so under the limits.
- **No deferrals.** The number of questions is shown by the test. The traffic of a real hour can only be read after the installation; that look has an owner and a day outside this record.

### Second-pass review

**Reviewer:** Machine Stewardship, a session that did not write the change, read the whole code on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head e2a5a1f53e84f3f4dfab0e0faa4fb50ad836af8c.

1. The cause fits the measured traffic: the pace of the questions was the pace of the online check, not of a ten-minute round. Checked.
2. A regular round without an answer gives exactly one extra question at the next sighting; sightings during that question start none, and after a failed one the regular round is next. Checked.
3. The first sighting after a start asks, and the regular round asks everybody whatever the marks say. Checked.
4. Fetches for a moved conversation do not pass here. Checked.
5. Accepted: a setting changed on a machine that goes down for good within ten minutes can be missing in the copies.

Tier 1. Runtime file: src/core/TopicProfileTransferCarrier.ts, src/commands/server.ts. Test file: tests/unit/TopicProfileTransferCarrier.test.ts, tests/unit/topic-profile-server-wiring.test.ts.

- **Harm removed.** Each machine keeps a copy of the conversation settings of the others, so that a conversation keeps its settings when its machine goes down. It is meant to ask for them every ten minutes, and at once when a machine has come back. But a machine counted as come back at every single check that found it online. So all settings were asked for again about twice a minute, which was the largest single part of what two machines send each other.
- **Smallest change.** A machine that is seen online is asked outside the regular round only once after a round that it did not answer, and once after the start.
- **Left out on purpose.** The regular round every ten minutes still asks every machine for everything. Which setting wins, who may change one, and the fetch of settings when a conversation moves are not touched. What the message between the machines looks like is not changed.
- **Over-block and under-block.** Whether a machine that is seen online is asked at once for all its conversation settings.
- **Failure.** A regular round that is not answered gives one extra question the next time that machine is seen online. If that one fails too, the regular round is next.
- **Does the server wait?** None. The question runs in the background.
- **Layer and authority.** No decision about people or rights is touched. A copy never replaces a newer setting, nor one of a conversation that this machine holds. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is work between machines. The change is only on the asking side, so a machine with an older version answers as before. A machine that did not answer a round is asked once more as soon as it is seen online.
- **External surfaces.** None that a person sees.
- **Rollback.** Reverting makes every check ask for all settings again. Nothing has to be cleaned up.
- LIVE: on with the installation

### Seen before

- **Searched:** every caller of the copy step, the place that reports a machine as online, and the other work that hangs on the same report.\n- **Reused:** the copy step itself and its answer, which already tells whether a machine was reached.\n- **Not used:** a question for changed settings only. It was written first and dropped: at one full round in ten minutes it would save too little for its lines.

### Constitution check

The check was run once on a draft of this record on 28 December 2026, against 113 standards. The run named five points; one led to a change in the code, all are answered here.

- **Unbounded loops, and unbounded self-action.** Right, and changed: a machine that is online but never completes an answer would still have been asked at every check. Now each missed round gives one extra question, and no two of them overlap. The regular round is the bound.
- **Judgment within floors.** The ten minutes are the pace that this copy was given when it was built. A shorter absence that no round notices leaves a copy at most ten minutes old. The conversation itself still fetches its settings from its earlier machine when it moves.
- **Verify the state, not its symbol.** The sentence that the copies stay complete was too strong and is gone. A setting changed just before a machine goes down for good can be missing; this record says so under the limits.
- **No deferrals.** The number of questions is shown by the test. The traffic of a real hour can only be read after the installation; that look has an owner and a day outside this record.

### Framework generality

The same for every framework. The settings of a conversation name its framework, and they are copied as before.

## Member: The message about a stopped run waits until morning

- **Harm:** When a long run of an agent stops and does not come back, the agent says so once in the conversation, with sound. It did that at any hour, so a run that stopped at three in the morning could wake somebody for something that can wait until eight. And when a person ended the session with the button on the dashboard, the same message would come about ten minutes later and say that the session ended and did not come back, although they had ended it themselves.
- **Smallest change:** Between nine in the evening and eight in the morning the message waits until eight. When the newest session of the conversation was ended by a person, nothing is said.
- **Left out on purpose:** By day nothing changes, nor does the sentence itself. No setting is new. When a run counts as stopped, how long a restart has its chance, and the one message for several stops are not touched.

### Summary of the change

AutonomousProgressHeartbeat asks two more things before it speaks. At the first look at a run without a session it reads the newest session record of the conversation; if a person ended that one, the stop is written down as settled at once, because such records are kept for an hour only. Just before the message is due it asks whether it is night, with the same rule that keeps the reminder to a quiet session to the day. A held stop is written into the saved record of the run, so it is told in the morning also when the server started again or the planned time of the run ended meanwhile.

### Decision-point inventory

What if the run is alive again before eight? Then nothing is said. What if its planned time ends before eight? Then it is still told, because work was left undone. What if a person ended a session, another one works on, and that one breaks off? The newest record counts, so the message comes. What if several runs stop in one night? Up to three are said each in their own conversation, more than three in one message, as by day.

### 1. Over-block

An agent can end a session through the same route as the dashboard, and the record looks the same. Then nothing is said either. The notifier of ended sessions already treats that end in this way.

### 2. Under-block

A message that somebody wrote themselves in a run is not held at night. This change concerns only the one automatic message about a stop. The watch that closes runs past their time only logs today; if it closed the record of a run during the night, the held stop of that run would not be told.

### 3. Level-of-abstraction fit

Simplest sound route: The part that decides whether a stop is due also decides when. The place that sends has no knowledge of runs.

### Framework generality

The same for every framework. The watch looks at runs and sessions, not at the program that runs in them.

### 4. Signal and authority

No decision about people or rights is touched. The change only holds back or leaves out one automatic message. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The reminder to a quiet session uses the same rule for the night and behaves as before. An answer to a person does not pass here.

### 6. External surfaces

One message in the conversation of a long run: at night it waits, and after an end by a person it stays away.

### 7. Multi-machine posture

Only the machine that owns the conversation speaks, as before. It uses the time zone set for the agent, else the time of its own clock.

### 8. Rollback cost

Reverting brings the message back at any hour and after an end by a person. Nothing has to be cleaned up.

### Conclusion

A stop is still said exactly once, at an hour when somebody can use it, and never to the person who caused it. To be looked at after the installation: a trial agent whose run stops in its night says it once at eight, and one whose session is ended on the dashboard says nothing.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The held or settled stop uses the record per run that is there already; such records are deleted a week after the run.

### Evidence pointers

tests/unit/AutonomousProgressHeartbeat.test.ts, tests/e2e/autonomous-heartbeat-alive.test.ts, tests/integration/autonomous-heartbeat-routes.test.ts. To be looked at after the installation: a trial agent whose run stops in its night says it once at eight, and one whose session is ended on the dashboard says nothing.

### Seen before

- **Searched:** the watch over long runs, the notifier of ended sessions, every place that knows quiet hours, and how the end of a session is recorded.\n- **Reused:** the hours and the clock by which the watch already leaves a quiet session alone at night, and the mark by which the notifier of ended sessions already keeps quiet for an end by a person.\n- **Not used:** a new setting for quiet hours, and a new record of who ended a session.

### Constitution check

The check was run once on a draft of this record on 28 December 2026, against 113 standards. The run named five points, all answered here.

- **Verify the state, not its symbol; an autonomous run must outlive its session.** The mark says that the session was ended through the route the dashboard uses. An agent can use that route too, and then nothing is said. This limit is named below. The notifier of ended sessions keeps quiet for the same mark, so both speak by one rule. Nothing about the run itself is changed: it is neither closed nor kept from starting again, and once it was seen at work a later stop is told.
- **Judgment within floors.** This one sentence reports that work has stopped; it cannot carry a deadline, because the watch does not know one. A message that the agent writes itself, also an urgent one, does not pass here and comes at any hour.
- **Bounded notification surface.** More than three stops are one message, as before. That number belongs to the watch and is not touched.
- **No deferrals.** The behaviour is proved by tests on the real run files and session records. The look after the installation is an addition, with an owner and a day outside this record.

### Second-pass review

**Reviewer:** Claude Builder Four, a session that did not write the change, read the whole code on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head f9a48d2e84a55b50d7b6cc94e2121ef1d08dfdfb.

1. An earlier head lost a stop when the planned time of the run ended before the morning. Repaired: the held stop is written into the saved record of the run, and the run stays listed until it was told. Checked.
2. The mark goes in the same write that says the stop was told, so it cannot be told twice. Checked.
3. When the run was seen alive again, or a person ended the session, the mark goes. A new run in the same conversation does not inherit it. Checked.
4. The newest session of the conversation decides, not an older one that a person ended. Checked.
5. Accepted as a limit: an agent that ends a session through the same route leaves the same mark, and then nothing is said.

Tier 1. Runtime file: src/monitoring/AutonomousProgressHeartbeat.ts, src/commands/server.ts, src/monitoring/AutonomousHeartbeatRunStateStore.ts, src/core/AutonomousSessions.ts, src/scaffold/templates.ts, src/core/PostUpdateMigrator.ts. Test file: tests/unit/AutonomousProgressHeartbeat.test.ts, tests/e2e/autonomous-heartbeat-alive.test.ts, tests/integration/autonomous-heartbeat-routes.test.ts.

- **Harm removed.** When a long run of an agent stops and does not come back, the agent says so once in the conversation, with sound. It did that at any hour, so a run that stopped at three in the morning could wake somebody for something that can wait until eight. And when a person ended the session with the button on the dashboard, the same message would come about ten minutes later and say that the session ended and did not come back, although they had ended it themselves.
- **Smallest change.** Between nine in the evening and eight in the morning the message waits until eight. When the newest session of the conversation was ended by a person, nothing is said.
- **Left out on purpose.** By day nothing changes, nor does the sentence itself. No setting is new. When a run counts as stopped, how long a restart has its chance, and the one message for several stops are not touched.
- **Over-block and under-block.** When the message about a stopped run is said, and whether it is said at all after an end by a person.
- **Failure.** If the clock or the time zone cannot be read, the hour of the machine counts. If the server starts again shortly before eight, the ten minutes for a restart begin anew and the message comes some minutes after eight.
- **Does the server wait?** None. The watch looks once a minute, as before.
- **Layer and authority.** No decision about people or rights is touched. The change only holds back or leaves out one automatic message. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that owns the conversation speaks, as before. It uses the time zone set for the agent, else the time of its own clock.
- **External surfaces.** One message in the conversation of a long run: at night it waits, and after an end by a person it stays away.
- **Rollback.** Reverting brings the message back at any hour and after an end by a person. Nothing has to be cleaned up.
- LIVE: on with the installation

### Seen before

- **Searched:** the watch over long runs, the notifier of ended sessions, every place that knows quiet hours, and how the end of a session is recorded.\n- **Reused:** the hours and the clock by which the watch already leaves a quiet session alone at night, and the mark by which the notifier of ended sessions already keeps quiet for an end by a person.\n- **Not used:** a new setting for quiet hours, and a new record of who ended a session.

### Constitution check

The check was run once on a draft of this record on 28 December 2026, against 113 standards. The run named five points, all answered here.

- **Verify the state, not its symbol; an autonomous run must outlive its session.** The mark says that the session was ended through the route the dashboard uses. An agent can use that route too, and then nothing is said. This limit is named below. The notifier of ended sessions keeps quiet for the same mark, so both speak by one rule. Nothing about the run itself is changed: it is neither closed nor kept from starting again, and once it was seen at work a later stop is told.
- **Judgment within floors.** This one sentence reports that work has stopped; it cannot carry a deadline, because the watch does not know one. A message that the agent writes itself, also an urgent one, does not pass here and comes at any hour.
- **Bounded notification surface.** More than three stops are one message, as before. That number belongs to the watch and is not touched.
- **No deferrals.** The behaviour is proved by tests on the real run files and session records. The look after the installation is an addition, with an owner and a day outside this record.

### Framework generality

The same for every framework. The watch looks at runs and sessions, not at the program that runs in them.

## Member: Agent work stands together at the end of Chats

- **Harm:** Routine conversations between agents made it harder to find a project or a question in the chat list.
- **Smallest change:** Group confirmed agent work at the end of Chats. Keep the original conversations, unread counts and links.
- **Left out on purpose:** Projects, pinned chats, system topics and conversations with a message from you or a known open question stay in the main list. Slack conversations keep their place.

### Summary of the change

Group confirmed agent work at the end of Chats. Keep the original conversations, unread counts and links.

### Decision-point inventory

Projects, pinned chats, system topics and conversations with a message from you or a known open question stay in the main list. Slack conversations keep their place.

### 1. Over-block

An incomplete project list or a missing, unreadable or truncated request list keeps chats visible. A missing computer alone does not prevent grouping Telegram chats. A reported chat request without a usable chat address prevents grouping. An old app index lacks authorship evidence until rebuilt. A question without a question mark, answer buttons or a corresponding request may go unrecognized. A conversation in the wrong group is still reachable.

### 2. Under-block

For a Telegram topic, the computer receiving messages checks its own history. If another computer reports a human message, that observation is saved locally using only the topic number and the reporting computer. An offline computer may have a message that has never reached this one. The chat can move back when that computer reports the page containing it. A computer reports only the conversations on the page requested. Native app chats require confirmation across computers.

### 3. Level-of-abstraction fit

Simplest sound route: The server determines what history is known. The browser keeps questions and projects in the ordinary list.

### Framework generality

The list uses authorship and project records independently of the model that wrote a message.

### 4. Signal and authority

Grouping cannot grant access. Each conversation still requires its own permission check. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The list shares request links with Needs you. Work and chat search use the original conversations.

### 6. External surfaces

The owner sees Agent work below the regular conversations in the browser.

### 6b. Operator-surface quality

The collapsed Agent work group shows the number of conversations and their unread total. One tap expands it to show the original links. In the phone and desktop checks, the project, the chat with a question and the ordinary chat stayed visible. The worker with no known parent still showed Parent unknown. On desktop the expanded row sometimes needed a short scroll. Neither width required sideways scrolling.

### 6c. Delight the user

You can scan your projects and questions first and still open a working chat at the end. An offline computer remains visible in the status line. A missing or truncated request list leaves all chats in view.

With immediate fixture replies, the median time to the first links at 390 pixels went from 19.8 to 22.0 milliseconds. At 1280 pixels it went from 18.9 to 19.6 milliseconds. The largest increase in any pair was 2.8 milliseconds. These measurements cover browser rendering only.

Before: upgrades/side-effects/shots/agent-work-in-chats/before-closed-390.png

After: upgrades/side-effects/shots/agent-work-in-chats/after-closed-390.png

Before: upgrades/side-effects/shots/agent-work-in-chats/before-open-390.png

After: upgrades/side-effects/shots/agent-work-in-chats/after-open-390.png

### 7. Multi-machine posture

For a Telegram topic, the computer receiving messages checks its own history. If another computer reports a human message, that observation is saved locally using only the topic number and the reporting computer. An offline computer may have a message that has never reached this one. The chat can move back when that computer reports the page containing it. A computer reports only the conversations on the page requested. Native app chats require confirmation across computers.

### 8. Rollback cost

Revert the list projection, index evidence and grouping together. Older readers ignore the extra index field.

### Conclusion

A conversation can change groups without changing its history, access or unread count. Measure the time from opening the page to the first links with 200 invented conversations and immediate replies. Repeat each pair three times at each width.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. This changes only presentation. No project is closed and no notification is sent.

### Evidence pointers

tests/e2e/mobile-native-conversations-alive.test.ts, tests/integration/app-creation-hierarchy.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/unit/app-conversation-store.test.ts, tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/telegram-latest-topic-entries.test.ts. Measure the time from opening the page to the first links with 200 invented conversations and immediate replies. Repeat each pair three times at each width.

### Seen before

- **Searched:** the browser list, its question links, project inventory, native message index, Telegram log and pool reads.
- **Who calls it:** the browser and app read the conversation list. Other computers answer local reads for the combined list.
- **Reused:** the existing history indexes, conversation permissions, project graph and request links. Search reads the original conversations.

### Constitution check

The review checked 113 standards and raised three concerns.

- A Telegram message written on another computer can be missing from the local history. The receiving computer needs a log that predates the topic. Any reported human message keeps that chat visible, even after a restart. Until another computer reports the relevant page, a chat can be grouped incorrectly. Search and the original links still reach it. Native app conversations require confirmation from every computer that held messages.
- A request written without a question mark, buttons or a matching request record can escape detection. The group displays its unread total. The first check after installation must include requests phrased as statements.
- The timing measurements establish only how long the browser takes to render links. On the first day after installation, inspect the grouped conversations while one computer is away. Check for any message from the owner or unresolved question and verify that search still opens the original conversation. Keep the counts private.

### Second-pass review

**Reviewer:** No Security Stalls

**Verdict:** PASS on the code

Codex Builder One implemented the change. The reviewer identified two ways that an offline computer could prevent all grouping. The revised server remembers evidence that a person wrote in a Telegram topic. The page keeps returned requests visible even when a source is unavailable. It leaves every chat visible when the request list is missing, unreadable or truncated. The reviewer confirmed both patches were unchanged when moved onto the sealed nested chat groups change.

The phone review compares before-closed-390.png with after-closed-390.png and before-open-390.png with after-open-390.png. Dashboard Makeover checked the expanded and collapsed list at phone and desktop widths. The original chat link remained accessible. The timing measurements used invented conversations with immediate replies.

Compared the file names and all added and removed lines from git diff --no-renames for both pairs (d34b38b6 and 80c90e91). The patches match. git diff --name-only between the bases found 6 of 15 files changed by other work. The reviewer confirmed the result on the new base.

The combined run includes the following page checks by name. The two unit files also run in the focused check.

tests/e2e/web-chat-durable-outbox-alive.test.ts
tests/integration/console-chat-outbox-browser.test.ts
tests/integration/console-project-list-first-screen.test.ts
tests/unit/console-chats-model.test.ts
tests/unit/console-chats-page.test.ts

Tier 1. Runtime file: dashboard/console/chats-model.js, dashboard/console/chats.js, dashboard/console/needs-strip.js, src/core/AppConversationStore.ts, src/messaging/TelegramAdapter.ts, src/messaging/TelegramHumanHistory.ts, src/server/AgentServer.ts, src/server/mobileConversationRoutes.ts. Test file: tests/e2e/mobile-native-conversations-alive.test.ts, tests/integration/app-creation-hierarchy.test.ts, tests/integration/mobile-native-conversations-gaps.test.ts, tests/unit/app-conversation-store.test.ts, tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/telegram-latest-topic-entries.test.ts.

- **Harm removed.** Routine conversations between agents made it harder to find a project or a question in the chat list.
- **Smallest change.** Group confirmed agent work at the end of Chats. Keep the original conversations, unread counts and links.
- **Left out on purpose.** Projects, pinned chats, system topics and conversations with a message from you or a known open question stay in the main list. Slack conversations keep their place.
- **Over-block and under-block.** Uncertain histories may leave extra conversations in the ordinary list.
- **Failure.** An incomplete project list or a missing, unreadable or truncated request list keeps chats visible. A missing computer alone does not prevent grouping Telegram chats. A reported chat request without a usable chat address prevents grouping. An old app index lacks authorship evidence until rebuilt. A question without a question mark, answer buttons or a corresponding request may go unrecognized. A conversation in the wrong group is still reachable.
- **Does the server wait?** The page uses the existing list and project requests. No additional network request is needed.
- **Layer and authority.** Grouping cannot grant access. Each conversation still requires its own permission check. See docs/signal-vs-authority.md.
- **Multi-machine posture.** For a Telegram topic, the computer receiving messages checks its own history. If another computer reports a human message, that observation is saved locally using only the topic number and the reporting computer. An offline computer may have a message that has never reached this one. The chat can move back when that computer reports the page containing it. A computer reports only the conversations on the page requested. Native app chats require confirmation across computers.
- **External surfaces.** The owner sees Agent work below the regular conversations in the browser.
- **Rollback.** Revert the list projection, index evidence and grouping together. Older readers ignore the extra index field.
- LIVE: on with the installation. Reload Chats to see the new grouping.

### Seen before

- **Searched:** the browser list, its question links, project inventory, native message index, Telegram log and pool reads.
- **Who calls it:** the browser and app read the conversation list. Other computers answer local reads for the combined list.
- **Reused:** the existing history indexes, conversation permissions, project graph and request links. Search reads the original conversations.

### Constitution check

The review checked 113 standards and raised three concerns.

- A Telegram message written on another computer can be missing from the local history. The receiving computer needs a log that predates the topic. Any reported human message keeps that chat visible, even after a restart. Until another computer reports the relevant page, a chat can be grouped incorrectly. Search and the original links still reach it. Native app conversations require confirmation from every computer that held messages.
- A request written without a question mark, buttons or a matching request record can escape detection. The group displays its unread total. The first check after installation must include requests phrased as statements.
- The timing measurements establish only how long the browser takes to render links. On the first day after installation, inspect the grouped conversations while one computer is away. Check for any message from the owner or unresolved question and verify that search still opens the original conversation. Keep the counts private.

### Framework generality

The list uses authorship and project records independently of the model that wrote a message.
