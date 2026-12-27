# Side-Effects Review — Group: an answer written during a restart is sent, a new agent lists outside services, and a stopped cleanup is named

**Version / slug:** `group-an-answer-survives-a-restart`

**Change class:** correction — corrects: observed: on 26 December 2026, in a trial run, an answer written while the server was down for a moment was given up as "outcome unknown" and never arrived; on 26 December 2026, in a trial run, a person who had received the answer was told that the message was not answered, because the answer had waited in the queue; on 26 December 2026 both service prompts required explicit enablement even on a newly created agent; read in the source on 26 December 2026, an automatic cleanup that has stopped says so only inside its own agent, so the daily report names a big folder but not the reason — surface: the Telegram reply script of an agent and the notice about unanswered messages in a conversation and the first list of services and a reminder after a relevant problem and GET /disk-steward and the disk report

1. **Harm, one per member:** (1) An answer written while the server was down for a moment never arrived. The script reported "outcome unknown", although the connection had been refused and nothing had been sent. Seen once, on 26 December 2026, in a trial run. (2) An answer that waited in the queue while the server started was written into the history as a message of the server. The watcher for unanswered messages does not count those, so the person could read "Your message was not answered" after the answer had arrived. The wrong notice was seen once, on 26 December 2026, in a trial run; the wrong label three times in the seven days before. (3) Two default settings hid the list of services and the reminders after a problem from owners of new agents: both had to be switched on by hand. (4) Each agent cleans up for itself and says only inside itself whether that still works. When a cleanup stopped, nothing outside showed it. The daily report named the folder that grew, not that its cleanup had been silent for days.
2. **Smallest change:** (1) A refused connection, or a name that is not found, puts the answer into the queue that is already there, marked as never sent. After the start the server sends it once. (2) The history row asks the same rule that already decides elsewhere whether a session wrote a queued message. (3) Where a setting is absent, the mark an agent gets at its creation decides. A setting that was made still counts first. (4) Each of the two cleaners of an agent keeps the time of its last good cleanup in an empty file. The daily measurement of the whole disk reads those times, and the report names a cleaner that is on and silent for over two days.
3. **Left out:** (1) A connection that breaks after the request began stays "outcome unknown" and is never sent again by itself. The queue, its limits and the checks before a send. (2) The watcher, what is sent, and rows written earlier. A queued message without a known session stays a message of the server. (3) The services themselves, the words of the list, the pauses between questions, the confirm page and the setting that lets older agents in. (4) What is cleaned, when and by whom, all switches, and the number of messages.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A refused connection counts as not sent | group-an-answer-survives-a-restart.md | upgrades/side-effects/an-answer-survives-a-restart.eli16.md |
| A queued answer is written into the history as the answer of its session | group-an-answer-survives-a-restart.md | upgrades/side-effects/an-answer-survives-a-restart.eli16.md |
| A new agent shows the list of services once after its first delivered reply | group-an-answer-survives-a-restart.md | upgrades/side-effects/an-answer-survives-a-restart.eli16.md |
| The disk report names a cleanup that is on and silent for over two days | group-an-answer-survives-a-restart.md | upgrades/side-effects/an-answer-survives-a-restart.eli16.md |

Two members stand on each other: the second was sealed on the first. The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** two of them bring an answer written during a restart to its reader and count it as an answer; the others are independent. One test run serves them; the two about an answer are undone together, or the second one first, and the others each alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** the history row of a queued answer is written for the answers that the first change puts into the queue. The others do not meet.
- **Which setting removes it?** The list of services has its two settings; for the others a revert does.

## Side-effects questions

1. **Over-block:** An older agent may miss a useful suggestion; its owner can still open Services. An agent that slept for over two days, or that is no longer started but still on the list, is named in the disk report.
2. **Under-block:** An answer that has waited longer than 30 minutes is handed back to its session. A reply over 32 KB is cut in the queue and not sent by itself. A queued answer whose session has ended in the meantime still counts as a message of the server, because nobody can say any more who wrote it. The first delivered reply may be a short acknowledgment, and the list can follow it. A cleaner that is on and never finished once since the installation reads "never seen" and stands in the route only.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** the members share no file. An answer that waited in the queue is written into the history as the answer of its session; that is why these two go together. The answer keeps its delivery number, so a repeated send is recognised. Rows of the history written earlier keep their label. The delivery receipt, the owner check and the limits on reminders apply as before. A planned pause of the cache cleaner after a good run, up to seven days, counts as alive.
6. **External surfaces:** the session reads one new line from the reply script: queued, or not sent; one wrong notice about an unanswered message no longer appears; the list of services in Telegram and a reminder after a relevant problem, on by default for agents marked at creation; GET /disk-steward has one more list in the result for the whole disk, and the disk report has one more line when a cleaner stopped.
7. **Multi-machine posture:** the reply script speaks to the server of its own machine, and the queue lies beside it. The mark of a new agent and its first delivery stay on one machine, so a machine that takes over later may not send the list of services. Each machine measures its own disk, and the disk status the machines share already has one more list.
8. **Rollback cost:** revert the commit, or one member's files. No migration. Answers already in the queue are sent or handed back by the same rules. The list of services is also switched off by its two settings. The empty files with the time of a cleanup stay and are ignored by the earlier code.

## Framework generality

The reply script, the history of a conversation, the list of services and the disk report are the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The refused connection: without the change exactly the nine planned cases of 66 fail. With it, joined with the main branch of 26 December, 2,073 unit, 240 integration and 150 end-to-end cases pass over four runs, none skipped; one case failed in the first run, was a fault of this change, and passes since its repair.
- The queued answer in the history: without the change exactly the two planned cases of 8 fail. With it, joined with the main branch of 26 December, 1,011 unit, 202 integration and 147 end-to-end cases pass, none skipped.
- The list of services: without the change exactly the five planned cases of 60 fail. With it, joined with the main branch of 26 December, 841 unit, 199 integration and 48 end-to-end cases pass, none skipped.
- The cleanup that stopped: without the change exactly the five planned cases of 35 fail. With it, joined with the main branch of 26 December, 563 unit, 32 integration and 14 end-to-end cases pass, none skipped.

## 6b. Operator-surface quality

No page changes. The list of services is the existing one, and each service can be declined. The new line of the disk report names the cleanup and the agent in plain words.

## 6c. Delight the user

An answer that was written arrives, and a new agent says once what it can set up. A cleanup that stopped is noticed before the disk is full.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The queue for replies runs as before; the reminders about a service keep their limits, one a day at most. The time of a cleanup is renewed at most once a day by the regular look, or by a run that ended.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the refused connection, three possible points, all answered in the record, one run for the queued answer, two possible points, both answered in the record, one run for the list of services, four possible points, all answered in the record, one run for the cleanup that stopped, 113 standards, five possible points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: An answer written while the server is down is no longer lost

- **Harm:** an answer written while the server was down for a moment never arrived. The script reported "outcome unknown, do not retry", although the connection had been refused and nothing had been sent. Seen once, on 26 December 2026, in a trial run. Every installation restarts the server, so it can happen on any day.
- **Smallest change:** a refused connection, or a name that is not found, puts the answer into the queue that is already there, marked as never sent. After the start the server sends it once.
- **Left out on purpose:** a connection that breaks after the request began stays "outcome unknown", with the same words, and is never sent again by itself. The queue, its limits and the checks before a send are not touched.

### Summary of the change

The script reads two exact error codes of curl as "nothing was sent" and uses the queue that is there. Tier 1, the lightest of the review levels: no route, no new stored field, no new authority; undone by a revert.

### Decision-point inventory

One: did a request leave? Decided by the two error codes of curl that end before a request can begin. Every other code counts as unknown.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

An answer that has waited longer than 30 minutes is handed back to its session. A reply too long for the queue is cut and not sent by itself. A proxy name that is not found stays "outcome unknown".

### 3. Level-of-abstraction fit

Simplest sound route: the script, because only it knows how the connection ended. The server keeps its rule for rows that were never sent.

### Framework generality

The script is the same for claude-code, codex-cli, gemini-cli and every other framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The answer keeps its delivery id, so a repeated send is recognised. If the first try is refused for an old token and the server is gone before the second, the second try counts, and nothing was sent.

### 6. External surfaces

No page and no message to a person. The session reads one new line from the script: queued, or not sent.

### 7. Multi-machine posture

The script speaks to the server of its own agent on its own machine, and the queue lies beside it. Nothing new is sent between machines.

### 8. Rollback cost

Revert the change. Answers already in the queue are sent or handed back by the same rules.

### Conclusion

A refused connection proves that nothing was sent. The answer waits in the queue instead of being lost. With the real script, the real curl and a real small server: refused = queued with zero attempts; broken after the start = unknown and not queued; a server error = queued with one attempt, as before. Through the production start the queued answer is sent once in two passes.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added. The pass that empties the queue runs as before.

### Evidence pointers

tests/integration/reply-while-server-is-down.test.ts, tests/e2e/reply-while-server-is-down-lifecycle.test.ts, tests/unit/telegram-reply-advisory-script.test.ts, tests/unit/recovery-policy.test.ts. With the real script, the real curl and a real small server: refused = queued with zero attempts; broken after the start = unknown and not queued; a server error = queued with one attempt, as before. Through the production start the queued answer is sent once in two passes.

### Seen before

- **Searched:** the reply script and its history, the queue, what the server does with a queued answer after a start, the two sibling scripts, and open pull requests.
- **Found:** the table near the end of the script already named a refused connection as a case for the queue, and so does its design document. A block in front of it ended the script first. That block came on 19 July 2026 (#1524) out of caution for requests that had already begun; until that day a refused connection was queued. The caution stays for those requests.
- **Found beside it:** the queue row said one attempt. The server reads one attempt without an answer as "outcome unknown" and never sends such a row. The answer would have been called queued and still been lost. The row now says zero attempts, which is true.
- **Found beside it:** with zero attempts the table of waiting times was read before its first entry and failed. It now begins with the first entry.
- **Reused:** the queue, its delivery id and the server's rule for rows that were never sent. No new queue and no new rule.
- **Honest limits:** "will be sent" holds for a server that is back within 30 minutes; after that the answer is handed back to its session and not sent late, as before. A reply too long for the queue (over 32 KB) is cut there and is not sent by itself. The script then prints only its older line "Queued for recovery" and not the new promise. The session still has the whole text.

### Constitution check

One completed run, 113 standards, three possible points, all answered. Two concern limits that were there before, and the record now says more about one of them.

- **Is an answer still useful after 31 minutes held back by a fixed limit?** The limit is older than this change and is not touched. It does not throw the answer away: the session that wrote it gets it back and judges whether it still fits. Before this change such an answer was lost at any age, also after ten seconds
- **Does the queue cut a long reply without saying where the whole text is?** The size limit of 32 KB is older too. A reply that was cut is marked as cut, and because of that mark the server never sends it by itself, so nobody gets half an answer. The whole text stays with the session that wrote it. The record now names the size, what the script prints in this case, and that the new promise is left out
- **Is the simplest robust route named?** Here it is by its name. Route: two exact error codes lead into the queue that is already there. Start: the reply script meets a refused connection. End: the answer is sent once, or it is back with its session. Weighed and not taken: a new queue, sending unknown outcomes again, and a change of the part that sends queued answers. The guards that apply are the existing ones: one delivery number for each answer, the rule for rows that were never sent, the 30 minutes and the 32 KB

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code on 26 December 2026.

**Verdict:** PASS on the code

1. Script, waiting times, installers and cases were read in full. The script puts only the two refused outcomes into the queue; every other broken connection keeps its words.
2. The zero in the queue row is the heart of the change: with one attempt the server would never have sent the row.
3. The three earlier versions named for the update are the scripts on the main line; the reader computed them again.
4. Asked for and done: the paper says that a reply too long for the queue is cut and is not sent by itself, and that the script does not promise it then.
5. A second reader, No Security Stalls, passed the same code on the same day and checked that a refused connection never follows a request that had left: each try starts fresh, and the only earlier request in the same run is one that was refused for an old token.

Tier 1. Runtime file: src/templates/scripts/telegram-reply.sh, src/templates/scripts/app-reply.sh, src/templates/scripts/slack-reply.sh, src/monitoring/delivery-failure-sentinel/recovery-policy.ts, src/core/PostUpdateMigrator.ts, src/core/AppReplyRelayInstaller.ts, src/core/SlackReplyRelayInstaller.ts, scripts/blocking-decision-surfaces-baseline.json. Test file: tests/integration/reply-while-server-is-down.test.ts, tests/e2e/reply-while-server-is-down-lifecycle.test.ts, tests/unit/telegram-reply-advisory-script.test.ts, tests/unit/recovery-policy.test.ts.

- **Harm removed.** An answer written while the server was down for a moment never arrived. The script reported "outcome unknown, do not retry", although the connection had been refused and nothing had been sent. Seen once, on 26 December 2026, in a trial run. Every installation restarts the server, so it can happen on any day.
- **Smallest change.** A refused connection, or a name that is not found, puts the answer into the queue that is already there, marked as never sent. After the start the server sends it once.
- **Left out on purpose.** A connection that breaks after the request began stays "outcome unknown", with the same words, and is never sent again by itself. The queue, its limits and the checks before a send are not touched.
- **Over-block and under-block.** Over-block: none. Under-block: an answer that waited longer than 30 minutes, or one too long for the queue, is still not sent by itself.
- **Failure.** If the queue cannot be written, the script says that the answer failed and does not call it queued, as before. If the server never comes back, the answer stays in the queue.
- **Does the server wait?** None. A refused connection is known at once.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The script speaks to the server of its own agent on its own machine, and the queue lies beside it. Nothing new is sent between machines.
- **External surfaces.** No page and no message to a person. The session reads one new line from the script: queued, or not sent.
- **Rollback.** Revert the change. Answers already in the queue are sent or handed back by the same rules.
- LIVE: on with the installation.

### Seen before

- **Searched:** the reply script and its history, the queue, what the server does with a queued answer after a start, the two sibling scripts, and open pull requests.
- **Found:** the table near the end of the script already named a refused connection as a case for the queue, and so does its design document. A block in front of it ended the script first. That block came on 19 July 2026 (#1524) out of caution for requests that had already begun; until that day a refused connection was queued. The caution stays for those requests.
- **Found beside it:** the queue row said one attempt. The server reads one attempt without an answer as "outcome unknown" and never sends such a row. The answer would have been called queued and still been lost. The row now says zero attempts, which is true.
- **Found beside it:** with zero attempts the table of waiting times was read before its first entry and failed. It now begins with the first entry.
- **Reused:** the queue, its delivery id and the server's rule for rows that were never sent. No new queue and no new rule.
- **Honest limits:** "will be sent" holds for a server that is back within 30 minutes; after that the answer is handed back to its session and not sent late, as before. A reply too long for the queue (over 32 KB) is cut there and is not sent by itself. The script then prints only its older line "Queued for recovery" and not the new promise. The session still has the whole text.

### Constitution check

One completed run, 113 standards, three possible points, all answered. Two concern limits that were there before, and the record now says more about one of them.

- **Is an answer still useful after 31 minutes held back by a fixed limit?** The limit is older than this change and is not touched. It does not throw the answer away: the session that wrote it gets it back and judges whether it still fits. Before this change such an answer was lost at any age, also after ten seconds
- **Does the queue cut a long reply without saying where the whole text is?** The size limit of 32 KB is older too. A reply that was cut is marked as cut, and because of that mark the server never sends it by itself, so nobody gets half an answer. The whole text stays with the session that wrote it. The record now names the size, what the script prints in this case, and that the new promise is left out
- **Is the simplest robust route named?** Here it is by its name. Route: two exact error codes lead into the queue that is already there. Start: the reply script meets a refused connection. End: the answer is sent once, or it is back with its session. Weighed and not taken: a new queue, sending unknown outcomes again, and a change of the part that sends queued answers. The guards that apply are the existing ones: one delivery number for each answer, the rule for rows that were never sent, the 30 minutes and the 32 KB

### Framework generality

The script is the same for claude-code, codex-cli, gemini-cli and every other framework.

## Member: An answer that waited in the queue counts as an answer

- **Harm:** an answer that waited in the queue while the server started was written into the history as a message of the server. The watcher for unanswered messages does not count those, so the person could read "Your message was not answered" after the answer had arrived. The wrong notice was seen once, on 26 December 2026, in a trial run; the wrong label three times in the seven days before.
- **Smallest change:** the history row asks the same rule that already decides elsewhere whether a session wrote a queued message.
- **Left out on purpose:** the watcher, what is sent, and rows written earlier. A queued message without a known session stays a message of the server.

### Summary of the change

One existing rule gets a second caller, and the session is passed along to it. Tier 1, the lightest of the review levels: no route, no stored field, no new authority; undone by a revert.

### Decision-point inventory

One: did a session write this message? Decided by the existing rule from the kind of the message and its proven session.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

A queued answer whose session has ended in the meantime still counts as a message of the server, because nobody can say any more who wrote it.

### 3. Level-of-abstraction fit

Simplest sound route: the history row, because the wrong label starts there. The watcher reads it correctly.

### Framework generality

The rule looks at the session and not at its framework: the same for claude-code, codex-cli, gemini-cli and every other.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands on the change that puts an answer into the queue when the server is down. Without this one such an answer would arrive and still be reported as missing.

### 6. External surfaces

No new text and no page. One wrong notice no longer appears.

### 7. Multi-machine posture

Each machine writes its own history rows for what it sends itself. Nothing new is sent between machines.

### 8. Rollback cost

Revert the change. Rows written in the meantime stay correct.

### Conclusion

The author of a queued answer is known and proven. The history now says so. The whole road with the real script, the production start and the real watcher: server gone, answer queued, server back, answer sent once, waiting message closed, no notice five minutes later. Only Telegram itself is a stand-in.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added.

### Evidence pointers

tests/e2e/queued-answer-counts-lifecycle.test.ts, tests/integration/telegram-recovered-reply-history.test.ts. The whole road with the real script, the production start and the real watcher: server gone, answer queued, server back, answer sent once, waiting message closed, no notice five minutes later. Only Telegram itself is a stand-in.

### Seen before

- **Searched:** every place that writes a history row for a message sent late, the watcher, the rule for who wrote a queued message, and open pull requests.
- **Found:** the rule was there, but private to one class. The history row had a shorter one of its own: only a direct session send counted as an answer.
- **Reused:** the existing rule, moved to where both can call it. No second copy.
- **Found beside it, not changed:** a message that one machine passes on to another for sending is always recorded as written by the agent, also when no session is known. That is another road and another line.
- **Honest limit:** rows that were written with the wrong label before the update keep it.

### Constitution check

One completed run, 113 standards, two possible points, both answered.

- **Is a queued answer of an ended session given a false author?** It keeps the label it has today, and the record names that as a limit. When the session is no longer known, nobody can prove who wrote the message, so it is not claimed for the agent. The change only turns a label that is known to be wrong into the right one; it makes no label worse
- **Is a stand-in for Telegram enough proof?** It is proof for everything on our side: the real script, the production start, the real watcher and the real history. The record says openly that only Telegram itself is a stand-in. The first real queued answer after the installation is looked at, and that look is written down as owed

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code on 26 December 2026.

**Verdict:** PASS on the code

1. One rule was moved and not copied; both places ask the same function.
2. The joined case goes the whole road: server gone, answer queued, server back, sent once, waiting message closed, no notice.
3. Tests that only name the large adapter file run again in the joined run.

Tier 1. Runtime file: src/messaging/telegram-origin/types.ts, src/messaging/telegram-origin/TelegramOriginService.ts, src/messaging/telegram-origin/TelegramOriginRuntime.ts, src/messaging/TelegramAdapter.ts. Test file: tests/e2e/queued-answer-counts-lifecycle.test.ts, tests/integration/telegram-recovered-reply-history.test.ts.

- **Harm removed.** An answer that waited in the queue while the server started was written into the history as a message of the server. The watcher for unanswered messages does not count those, so the person could read "Your message was not answered" after the answer had arrived. The wrong notice was seen once, on 26 December 2026, in a trial run; the wrong label three times in the seven days before.
- **Smallest change.** The history row asks the same rule that already decides elsewhere whether a session wrote a queued message.
- **Left out on purpose.** The watcher, what is sent, and rows written earlier. A queued message without a known session stays a message of the server.
- **Over-block and under-block.** Over-block: none. Under-block: rows written before the update keep the wrong label.
- **Failure.** If the session is not known, the row says server, as before, and the person may still get the notice. The answer itself is sent in any case.
- **Does the server wait?** None. One comparison when a row is written.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes its own history rows for what it sends itself. Nothing new is sent between machines.
- **External surfaces.** No new text and no page. One wrong notice no longer appears.
- **Rollback.** Revert the change. Rows written in the meantime stay correct.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that writes a history row for a message sent late, the watcher, the rule for who wrote a queued message, and open pull requests.
- **Found:** the rule was there, but private to one class. The history row had a shorter one of its own: only a direct session send counted as an answer.
- **Reused:** the existing rule, moved to where both can call it. No second copy.
- **Found beside it, not changed:** a message that one machine passes on to another for sending is always recorded as written by the agent, also when no session is known. That is another road and another line.
- **Honest limit:** rows that were written with the wrong label before the update keep it.

### Constitution check

One completed run, 113 standards, two possible points, both answered.

- **Is a queued answer of an ended session given a false author?** It keeps the label it has today, and the record names that as a limit. When the session is no longer known, nobody can prove who wrote the message, so it is not claimed for the agent. The change only turns a label that is known to be wrong into the right one; it makes no label worse
- **Is a stand-in for Telegram enough proof?** It is proof for everything on our side: the real script, the production start, the real watcher and the real history. The record says openly that only Telegram itself is a stand-in. The first real queued answer after the installation is looked at, and that look is written down as owed

### Framework generality

The rule looks at the session and not at its framework: the same for claude-code, codex-cli, gemini-cli and every other.

## Member: New agents offer help setting up outside services

- **Harm:** two default settings hid the services list and problem reminders from owners of new agents. The production route required explicit enablement for both.
- **Smallest change:** use the existing newAgentAt mark when either setting is absent. An explicit setting still takes priority.
- **Left out on purpose:** the services themselves, the words of the list, the pauses between questions, the confirm page and the setting that lets older agents in (it stays off).

### Summary of the change

The server reads the existing creation mark when settings are absent. The same reminder rule covers problem recording, missing secrets, restores, outages and sending. A successful reminder and a reported error each leave a feature evidence row. No configuration is written. The list was turned on for new agents without the two separate runs the plan first called for, one on a test agent and one on the development agent.

LIVE: on with the installation

### Decision-point inventory

An owner can receive an offer after a delivered response. The service still needs approval. A recorded refusal remains in effect.

### 1. Over-block

An older agent may miss a useful suggestion. Its owner can still open Services and choose what to set up.

### 2. Under-block

The first delivered reply may be a short acknowledgment. An agent created before this update can still receive its first list if it already carries the creation mark.

### 3. Level-of-abstraction fit

Simplest sound route: The existing route settings and creation record determine eligibility.

### Framework generality

The same server handles Claude Code, Codex CLI and Gemini CLI.

### 4. Signal and authority

A reminder grants no permission. Only an approved choice can start setup. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing delivery receipt, owner checks, replication and limits on reminders continue to apply. Turning off one prompt does not change the other setting.

### 6. External surfaces

The existing Telegram service list and reminders after a relevant problem are now enabled by default for agents marked at creation.

### 7. Multi-machine posture

The machine holding the conversation sends the offer. Machines share choices when replication is on. The creation mark and first delivery record stay local. A new holder without those records can miss an offer.

### 8. Rollback cost

Revert the commit, or set recommendedServices.offers.enabled and recommendedServices.reoffers.enabled to false. Kept answers stay.

### Conclusion

Marked agents can offer services after delivery. Owners can disable the two prompts independently. Both revisions passed type checking on the original base and again on release 1.3.2721. The change also passed type checking with main on 26 December 2026.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. This change adds no scheduler. The existing event loop stops offering a problem after delivery. It drops events after 30 days and lets a pending reservation expire after seven days. Only a new observation after the applicable pause can trigger another offer for that same problem. Independent observations have no lifetime cap.

### Evidence pointers

tests/e2e/recommended-services-alive.test.ts, tests/integration/first-result-wiring.test.ts, tests/integration/recommended-services-reoffers.test.ts, tests/unit/recommended-services-wiring.test.ts. Both revisions passed type checking on the original base and again on release 1.3.2721. The change also passed type checking with main on 26 December 2026.

### Seen before

- **Searched:** The settings readers, defaults, migration code, creation paths and route tests were inspected.
- **Found:** Creation writes newAgentAt for a blank home. The updater leaves the settings unset. Previously both prompts required explicit enablement.
- **Differs:** This change uses the creation mark for both defaults. It preserves the owner-specific admission path for explicitly enabled offers.

### Constitution check

One completed run on 26 December 2026 checked 113 standards and raised four possible issues. All four are addressed here. Two standard references could not be resolved. The following answers cover the concerns as written.

- **Machine transfer.** The choice ledger replicates. The existing creation mark and receipt are local to the machine that can prove them. After a transfer the new holder may miss an offer. Copying a creation mark to another installation or treating a reply from a different endpoint as local proof would change eligibility. This change leaves that limitation visible and keeps the services available on request.
- **Reminder limits.** The service specification already limits reminders across services to one a day and separates reminders for the same problem by 90, 180 and then 360 days. A different problem may have to wait. The rules limit unsolicited contact after a refusal. An owner can ask for help immediately. The change preserves the existing limits without claiming that those intervals are optimal.
- **Older agents.** The authorized rollout covers agents marked at creation. An owner-specific migration record alone does not opt an older installation into a new default. An existing explicit setting still applies. The services remain available on request.
- **When reminders stop.** Each problem has a finite lifetime. The decision code in src/recommended/reoffers.ts discards events after 30 days, expires a pending reservation after seven days, and treats an event at or before the last delivery as spent. Delivery never creates a new problem. A later, independently observed problem can qualify again after the pause. There is no lifetime cap across distinct observations. Turning reminders off stops recording and sending them.

### Second-pass review

**Reviewer:** Ladder Operations, independent of the builders.

**Verdict:** PASS on the code and test selection on 26 December 2026.

The reviewer confirmed that creation of a blank agent home sets the mark. Later admission of an individual owner enables neither default. Explicit refusals remain in effect. A failed reminder and a successful delivery record fixed descriptions under the feature name counted by monitoring.

The reviewed selection includes the creation mark, service routes, delivered result, reminder behavior and voice event. The broader verification run adds seven checks covering creation, monitoring and voice notes. The two separate live trials in the earlier rollout plan were skipped.

The first accepted reply can be a brief acknowledgment. The creation mark and first delivery proof remain local to one machine. A new holder without those records may miss the list.

Tier 1. Runtime file: src/core/types.ts, src/data/awareness/recommended-services-reoffers.md, src/server/CapabilityIndex.ts, src/server/recommendedServiceRoutes.ts, src/server/routes.ts. Test file: tests/e2e/recommended-services-alive.test.ts, tests/integration/first-result-wiring.test.ts, tests/integration/recommended-services-reoffers.test.ts, tests/unit/recommended-services-wiring.test.ts.

- **Harm removed.** Two default settings hid the services list and problem reminders from owners of new agents. The production route required explicit enablement for both.
- **Smallest change.** Use the existing newAgentAt mark when either setting is absent. An explicit setting still takes priority.
- **Left out on purpose.** The services themselves, the words of the list, the pauses between questions, the confirm page and the setting that lets older agents in (it stays off).
- **Over-block and under-block.** An agent whose first answer cannot be proven as delivered, for example on WhatsApp, sends no list. That is known and stays.
- **Failure.** An unsuccessful send leaves a reservation for retry. A reported reminder error records a fixed description without the error text. If the creation mark cannot be read, the defaults stay off.
- **Does the server wait?** The server reads a small existing local record synchronously. The change adds no network wait to the first reply.
- **Layer and authority.** A reminder grants no permission. Only an approved choice can start setup. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine holding the conversation sends the offer. Machines share choices when replication is on. The creation mark and first delivery record stay local. A new holder without those records can miss an offer.
- **External surfaces.** The existing Telegram service list and reminders after a relevant problem are now enabled by default for agents marked at creation.
- **Rollback.** Revert the commit, or set recommendedServices.offers.enabled and recommendedServices.reoffers.enabled to false. Kept answers stay.
- LIVE: on with the installation

### Seen before

- **Searched:** The settings readers, defaults, migration code, creation paths and route tests were inspected.
- **Found:** Creation writes newAgentAt for a blank home. The updater leaves the settings unset. Previously both prompts required explicit enablement.
- **Differs:** This change uses the creation mark for both defaults. It preserves the owner-specific admission path for explicitly enabled offers.

### Constitution check

One completed run on 26 December 2026 checked 113 standards and raised four possible issues. All four are addressed here. Two standard references could not be resolved. The following answers cover the concerns as written.

- **Machine transfer.** The choice ledger replicates. The existing creation mark and receipt are local to the machine that can prove them. After a transfer the new holder may miss an offer. Copying a creation mark to another installation or treating a reply from a different endpoint as local proof would change eligibility. This change leaves that limitation visible and keeps the services available on request.
- **Reminder limits.** The service specification already limits reminders across services to one a day and separates reminders for the same problem by 90, 180 and then 360 days. A different problem may have to wait. The rules limit unsolicited contact after a refusal. An owner can ask for help immediately. The change preserves the existing limits without claiming that those intervals are optimal.
- **Older agents.** The authorized rollout covers agents marked at creation. An owner-specific migration record alone does not opt an older installation into a new default. An existing explicit setting still applies. The services remain available on request.
- **When reminders stop.** Each problem has a finite lifetime. The decision code in src/recommended/reoffers.ts discards events after 30 days, expires a pending reservation after seven days, and treats an event at or before the last delivery as spent. Delivery never creates a new problem. A later, independently observed problem can qualify again after the pause. There is no lifetime cap across distinct observations. Turning reminders off stops recording and sending them.

### Framework generality

The same server handles Claude Code, Codex CLI and Gemini CLI.

## Member: An automatic cleanup that stopped is named in the disk report

- **Harm:** read in the source on 26 December 2026: each agent cleans up for itself and says only inside itself whether that still works. When a cleanup stopped, nothing outside showed it. The daily report named the folder that grew, not that its cleanup had been silent for days.
- **Smallest change:** each of the two cleaners of an agent keeps the time of its last good cleanup in an empty file. The daily measurement of the whole disk, which finds every agent already, reads those times. The report names a cleaner that is on and silent for over two days.
- **Left out on purpose:** what is cleaned, when and by whom; all switches; the number of messages. The report is the one that is sent anyway.

### Summary of the change

Two empty files for each cleaner, read by the daily measurement, one line in the report. Tier 1, the lightest of the review levels: it deletes nothing, sends no additional message, has no switch and is undone by a revert.

### Decision-point inventory

One: has a cleaner stopped? On, seen before, and no good end for over two days. It decides only whether a line is written.

### 1. Over-block

Nothing is blocked. A line can be too much: an agent that slept for over two days, or that is no longer started but still on the list, is named.

### 2. Under-block

A cleaner that is on and never finished once since the installation reads "never seen" and stands in the route only. A cleanup whose tools are always busy counts as ended well.

### 3. Level-of-abstraction fit

Simplest sound route: the cleaner writes the time itself at the place where it knows that it ended well, and the one part that already visits every agent reads it.

### Framework generality

The change is in the server. It is the same for sessions of claude-code, codex-cli, gemini-cli and every other framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The cleaner of work copies writes only its own time; the disk watch writes the time of the caches and both "switched off" files. A planned pause after a good run, up to seven days, counts as alive.

### 6. External surfaces

GET /disk-steward has one more list in the whole-disk result: agent, cleaner, state and time. The disk report has one more line when a cleaner stopped. The names of agents are cleaned as in the other lines.

### 7. Multi-machine posture

Each machine measures its own disk and reads the agents on it. The result travels with the disk status the machines share already; a machine on an older version sends none and none is shown.

### 8. Rollback cost

Revert the change. The empty files stay and are ignored by the earlier code.

### Conclusion

A cleanup that stops is now noticed from outside after two days, without a new watcher or message. No measurement was needed: whether a cleanup said from outside that it was alive is a yes or no, and the source says no.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added. The times are renewed at most once a day by the regular look, or by a run that ended.

### Evidence pointers

tests/unit/diskSteward.test.ts, tests/unit/diskSteward-wholeDisk.test.ts, tests/unit/diskStewardPoster.test.ts, tests/unit/agent-worktree-reaper-out-of-process.test.ts, tests/e2e/disk-steward-lifecycle.test.ts. No measurement was needed: whether a cleanup said from outside that it was alive is a yes or no, and the source says no.

### Seen before

- **Searched:** the two cleaners, the measurement of the whole disk, the report, the route, the specification and open pull requests.
- **Found:** the cleaner of work copies kept the time of its last pass in memory only. The cache cleaner kept it in a file that only its own agent reads.
- **Found by the reader and repaired:** a run that dies before its first removal has already written one report; only the report written at the end counts now. And the first run after some days without the server would have named its own agent.
- **Found by the disk session and repaired:** one shared time would let a living cache cleaner hide a dead cleaner of work copies. Each has its own.
- **Reused:** the measurement, its list of agents, the route and the report. No new watcher and no new message.
- **Honest limits:** a cleaner that is on and has never finished once reads "never seen", because an agent on an older version looks the same; the report does not name it. An agent that is no longer started but still on the list is named until it is taken off, and so is one whose whole disk watch was switched off after it had been alive. A run in which one kind of cleanup fails counts as not ended well. A cleanup whose tools are always busy counts as ended well. After a sleep of over two days another agent can be named once. After more than two days without the server the cleaner of work copies can be named once as well, because its own first run may end after the measurement. A run in which every single removal fails still ends and counts as alive; the failures stand in that cleaner's own status.

### Constitution check

One completed run, 113 standards, five possible points, all answered.

- **Does "alive" promise that something was removed?** No. It says that the cleaner still runs to its end. That was the gap: a cleaner that had stopped was seen by nobody. Whether a single removal failed stands in the status of that cleaner, as before, and the record names this limit
- **Why two days, and why seven days of pause?** A cleaner of work copies runs every hour and the disk is looked at many times a day, so two silent days are no accident. Seven days is the longest pause the existing schedule of the cache cleaner plans by itself. Too long or too short costs one line in a report, never a deletion. A long sleep can name an agent once; the record says so
- **Who may see the names of the agents?** The same readers as before. The route needs the key of the agent, and the report names agents by their folders already today
- **Is it proven, or only listed?** The new cases run on the code without the change and fail there by name, and pass with it; the counts of both runs stand in the record. One of them goes the whole way: the times on disk, the measurement, the sentence in the report
- **Is this the simplest way, and why not use the time that exists?** The existing time of the cache cleaner stands in a file with other content that only its own agent reads, and it is not renewed when there was nothing to clean. An empty file shows a time to everybody and content to nobody. The cleaner of work copies had no time on disk at all

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code twice on 26 December 2026; the disk session read whether the result says what it is meant to say.

**Verdict:** PASS on the code

1. Found in the first reading and repaired, each with its case: a run that dies before its first removal counted as alive, and the first run after some days without the server named its own agent.
2. Found by the disk session and repaired: one shared time let a living cache cleaner hide a dead cleaner of work copies.
3. The limits that were named in both readings stand in the record.

Tier 1. Runtime file: src/monitoring/diskSteward/cleanupMark.ts, src/monitoring/diskSteward/wholeDisk.ts, src/monitoring/DiskSteward.ts, src/monitoring/DiskStewardPoster.ts, src/monitoring/AgentWorktreeReaper.ts, src/monitoring/agentWorktreeReclaimRunner.ts. Test file: tests/unit/diskSteward.test.ts, tests/unit/diskSteward-wholeDisk.test.ts, tests/unit/diskStewardPoster.test.ts, tests/unit/agent-worktree-reaper-out-of-process.test.ts, tests/e2e/disk-steward-lifecycle.test.ts.

- **Harm removed.** Read in the source on 26 December 2026: each agent cleans up for itself and says only inside itself whether that still works. When a cleanup stopped, nothing outside showed it. The daily report named the folder that grew, not that its cleanup had been silent for days.
- **Smallest change.** Each of the two cleaners of an agent keeps the time of its last good cleanup in an empty file. The daily measurement of the whole disk, which finds every agent already, reads those times. The report names a cleaner that is on and silent for over two days.
- **Left out on purpose.** What is cleaned, when and by whom; all switches; the number of messages. The report is the one that is sent anyway.
- **Over-block and under-block.** Over-block: nothing is blocked. An agent that slept for over two days can be named once. Under-block: a cleaner that never finished once is not named.
- **Failure.** If a time cannot be written, for example on a full disk, that is logged, the cleanup itself goes on, and the next look tries again. If a time cannot be read, it counts as never seen, so nothing false is reported.
- **Does the server wait?** None. At most four files per agent are looked at once a day, for at most fifty agents.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine measures its own disk and reads the agents on it. The result travels with the disk status the machines share already; a machine on an older version sends none and none is shown.
- **External surfaces.** GET /disk-steward has one more list in the whole-disk result: agent, cleaner, state and time. The disk report has one more line when a cleaner stopped. The names of agents are cleaned as in the other lines.
- **Rollback.** Revert the change. The empty files stay and are ignored by the earlier code.
- LIVE: on with the installation.

### Seen before

- **Searched:** the two cleaners, the measurement of the whole disk, the report, the route, the specification and open pull requests.
- **Found:** the cleaner of work copies kept the time of its last pass in memory only. The cache cleaner kept it in a file that only its own agent reads.
- **Found by the reader and repaired:** a run that dies before its first removal has already written one report; only the report written at the end counts now. And the first run after some days without the server would have named its own agent.
- **Found by the disk session and repaired:** one shared time would let a living cache cleaner hide a dead cleaner of work copies. Each has its own.
- **Reused:** the measurement, its list of agents, the route and the report. No new watcher and no new message.
- **Honest limits:** a cleaner that is on and has never finished once reads "never seen", because an agent on an older version looks the same; the report does not name it. An agent that is no longer started but still on the list is named until it is taken off, and so is one whose whole disk watch was switched off after it had been alive. A run in which one kind of cleanup fails counts as not ended well. A cleanup whose tools are always busy counts as ended well. After a sleep of over two days another agent can be named once. After more than two days without the server the cleaner of work copies can be named once as well, because its own first run may end after the measurement. A run in which every single removal fails still ends and counts as alive; the failures stand in that cleaner's own status.

### Constitution check

One completed run, 113 standards, five possible points, all answered.

- **Does "alive" promise that something was removed?** No. It says that the cleaner still runs to its end. That was the gap: a cleaner that had stopped was seen by nobody. Whether a single removal failed stands in the status of that cleaner, as before, and the record names this limit
- **Why two days, and why seven days of pause?** A cleaner of work copies runs every hour and the disk is looked at many times a day, so two silent days are no accident. Seven days is the longest pause the existing schedule of the cache cleaner plans by itself. Too long or too short costs one line in a report, never a deletion. A long sleep can name an agent once; the record says so
- **Who may see the names of the agents?** The same readers as before. The route needs the key of the agent, and the report names agents by their folders already today
- **Is it proven, or only listed?** The new cases run on the code without the change and fail there by name, and pass with it; the counts of both runs stand in the record. One of them goes the whole way: the times on disk, the measurement, the sentence in the report
- **Is this the simplest way, and why not use the time that exists?** The existing time of the cache cleaner stands in a file with other content that only its own agent reads, and it is not renewed when there was nothing to clean. An empty file shows a time to everybody and content to nobody. The cleaner of work copies had no time on disk at all

### Framework generality

The change is in the server. It is the same for sessions of claude-code, codex-cli, gemini-cli and every other framework.
