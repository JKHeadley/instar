# Side-Effects Review — Group: a handed-over conversation keeps its new agent, and a project list shows the last message

**Version / slug:** `group-newer-agent-stays-and-lists-show-messages`

**Change class:** correction — corrects: observed: shown on 25 December 2026 with the real conversation record and made-up agents: a start that ended late put its own name and session over a newer handover; no live case is known; on 25 December 2026 an agent asked for the projects showed about a third of them with an old date although somebody had written in most of those topics that day — surface: the record of a conversation with another agent on the same machine and the answer to the question which projects there are

1. **Harm, one per member:** (1) An agent on the same computer writes, and a session is started to answer. If the conversation is handed to a different agent before that start is finished, the finished start wrote its own agent and session over the newer ones, and the next message of the agent now responsible went to a new, empty conversation. Shown with made-up agents; no live case is known. (2) In a list of projects about a third showed an old date, although somebody had written in most of their topics that same day. The date was that of the record, and an owner reads it as standstill. Seen once, in a test on 25 December 2026.
2. **Smallest change:** (1) Before anything waits, the router notes whom the conversation belongs to and which session serves it. The finished start compares this note inside the write itself. If the conversation went to a different agent, the newer record stands and one line in the log says so. (2) The full guide row for this question says that the date of a record is never shown. Only the last message counts, and only from seven days on.
3. **Left out:** (1) Conversations with agents on other computers, starts of a kept session, agents with several people, resuming a session, handing a message into a running one, and who may write to this agent. (2) A new route that delivers the dates with the projects, a change to the records or to the Work page, and the short row, which sends the agent to the full one.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The record as the start found it is compared inside the write | group-newer-agent-stays-and-lists-show-messages.md | upgrades/side-effects/newer-agent-stays-and-lists-show-messages.eli16.md |
| The full guide row names the date that counts and forbids the date of a record | group-newer-agent-stays-and-lists-show-messages.md | upgrades/side-effects/newer-agent-stays-and-lists-show-messages.eli16.md |

The members share no file. Each was read alone by somebody other than its author: the code of S1308 by Identity and Security Levels and its package by No Security Stalls, S1339 by Ladder Operations.

## Decision points

- **Why together:** each corrects one thing that was seen in a test or shown with made-up agents, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A finished start no longer enters itself into a conversation that went to a different agent in the meantime. Its own key learned during the start, more messages and an expired record are saved as before.
2. **Under-block:** Only the first start of a session by a signed message from an agent on the same computer is covered. The session that was started is not cancelled and can go on with the first message. A conversation that is not among the newest ones the server lists has no date, and the row says that this means no date. An agent that reads only the short row does not get this rule.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Which conversation a message joins is decided before and stays the same. The verified signer decides before any name, because two agents may carry the same one. A record that has expired is taken over as before. The route with the last messages exists and is only read. The row stands in the reference file, so the core guide does not grow.
6. **External surfaces:** One new line in the log when a newer record is left standing, with the first eight characters of the conversation id and without text or name; What the owner reads after asking for the projects.
7. **Multi-machine posture:** the record of a conversation belongs to the computer that received the message; the dates in a project list come from all computers of the agent, and one that did not answer is named.
8. **Rollback cost:** revert the commit, or one member's files. No migration; nothing is stored differently. Installed agents get the row with the update, and one whose owner chose the full layout of the guide keeps the older row until the guide is renewed.

## Framework generality

The comparison runs after the start of a session, whichever framework was started, and the guide row is the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The late start: joined with main all 2,064 cases of 107 files pass (1,178 unit, 571 integration, 315 end to end), and one more is switched off on main itself; without the change exactly the six planned ones of 21 cases fail.
- The project list: joined with main all 1,545 cases pass (1,486 unit, 45 integration, 14 end to end), none skipped; without the change exactly the one planned case fails.

## 6b. Operator-surface quality

No new button and no new page.

## 6c. Delight the user

An agent finds its conversation again after a handover, and a project in which somebody wrote today no longer looks abandoned.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing is sent by itself; the comparison runs once, inside a write that happens anyway.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 25 December 2026, both runs completed; every point is answered in the member's record: one run for the late start, one point, answered in the record, one run for the project list, three points, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A start that ends late leaves a newer handover alone

- **Harm:** an agent on the same machine writes, and a session is started to answer. Starting takes a while. If the conversation is handed to a different agent in that time, the finished start wrote its own peer and session into the record as if nothing had happened. The newer handover was lost: the next message of the agent now responsible went to a new, empty conversation. This was shown with made-up agents. No live case is known, and none could be counted, because the record keeps no times for it.
- **Smallest change:** before anything waits, the router notes whom the conversation belongs to and which session serves it. When the start is finished, the record is compared with that note inside the write itself. If it now belongs to a different agent, the newer record stands and one line in the log says so, without any text of a message.
- **Left out on purpose:** conversations over the relay, warm starts, an agent with several people, resuming a session, handing a message into a running session, and who may write to this agent.

### Summary of the change

src/threadline/ThreadlineRouter.ts reads the starting point of the record before anything waits and passes it to the save after a cold start by a signed local message. src/threadline/ThreadResumeMap.ts compares inside the write: first the verified signer, before any name, then peer and session. If the conversation went to somebody else, the record stays and the save says so. Tier 1.

### Decision-point inventory

One: whether a finished start may enter itself. It may not if the kept signer is now a different one than at the start and not the starter, or if the peer is now somebody other than the starter and peer or session differ from the start.

### 1. Over-block

None known. The own key learned during the start, a higher count of messages, an older peer that nobody touched and an expired record are cases that must be saved as before.

### 2. Under-block

Only cold starts by a signed local message on an agent with one person are covered. Relay messages, warm starts, resuming and handing a message into a running session are unchanged.

### 3. Level-of-abstraction fit

Simplest sound route: the write of the record, the only place where the newest state and the older note are both at hand.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The comparison runs after the start, whichever framework was started.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Which conversation a message joins is decided before, as in #5275, and stays the same. Memory privacy, the relay and the reply check are not touched. On an agent with several people a conversation belongs to one key, written once (claimOwner in src/threadline/ThreadResumeMap.ts); a message of a different agent gets a conversation of its own there, so it is never handed to a different owner.

### 6. External surfaces

No stored field, no setting and no answer of the program to the outside changes. One line is added to the log when a newer record is left standing: the first eight characters of the conversation id, no text and no name.

### 7. Multi-machine posture

Machine-local, as the messages concerned are. The record belongs to the machine that received the message.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The change can only leave a newer record standing. It lets nobody into a conversation. On 25 December 2026, with the real conversation record and made-up agents: without the comparison the finished start replaced the newer peer and session, both where a signer was kept and where none ever was. With it, peer, session and signer of the newer record survive.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The change adds nothing that repeats and nothing that is sent by itself.

### Evidence pointers

tests/unit/ThreadResumeMap-local-signer.test.ts, tests/integration/threadline/local-signer-keeps-its-thread.test.ts. On 25 December 2026, with the real conversation record and made-up agents: without the comparison the finished start replaced the newer peer and session, both where a signer was kept and where none ever was. With it, peer, session and signer of the newer record survive.

### Seen before

- **Searched:** every place that saves a conversation record after waiting, the earlier change that keeps the verified signer (#5275), open changes in the same files.
- **Found:** the signer kept since #5275 shows only one of the two starting states. A conversation that never had a signer needs the comparison of peer and session.
- **Differs:** the store already protects two writes at the same moment. It cannot know that a write rests on something read long before.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here and in the record. No code changed.

- **Only agents with one person are covered; what about a team?** On an agent with several people a conversation belongs to one key, and that owner is written once and never replaced (claimOwner in src/threadline/ThreadResumeMap.ts). A message of a different agent is moved to a conversation of its own before any session is started. So the conversation cannot go to a different owner while a start is running, which is the case repaired here. The record now gives this reason instead of only leaving the case out.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change. It read the difference twice on 25 December 2026, on version ec391822. The difference on this base has the same checksum (cff7ba61c9a3). No Security Stalls reads the package before it is accepted.

**Verdict:** PASS on the code, by reading. One gap was found and repaired.

1. Two agents may carry the same name. The first version looked at the name too early, so a different agent with the same name could still have been overwritten. Now the verified signer decides first, and a case with two signers of one name reads the record again from disk.
2. The public words are limited to what the change does: the first start of a session by a signed message from another local agent. The started session is not cancelled.
3. A changed session alone proves nothing about who is behind it, so nothing is concluded from it.

Tier 1. Runtime file: src/threadline/ThreadResumeMap.ts, src/threadline/ThreadlineRouter.ts. Test file: tests/unit/ThreadResumeMap-local-signer.test.ts, tests/integration/threadline/local-signer-keeps-its-thread.test.ts.

- **Harm removed.** An agent on the same machine writes, and a session is started to answer. Starting takes a while. If the conversation is handed to a different agent in that time, the finished start wrote its own peer and session into the record as if nothing had happened. The newer handover was lost: the next message of the agent now responsible went to a new, empty conversation. This was shown with made-up agents. No live case is known, and none could be counted, because the record keeps no times for it.
- **Smallest change.** Before anything waits, the router notes whom the conversation belongs to and which session serves it. When the start is finished, the record is compared with that note inside the write itself. If it now belongs to a different agent, the newer record stands and one line in the log says so, without any text of a message.
- **Left out on purpose.** Conversations over the relay, warm starts, an agent with several people, resuming a session, handing a message into a running session, and who may write to this agent.
- **Over-block and under-block.** Peer, session and signer of the newer record survive. The write itself still raises the version number of the record. The session that was started is not cancelled and is not entered in the record. The session that already started can continue processing the original message.
- **Failure.** If the starting point is not known, the start is saved as before this change.
- **Does the server wait?** None. A few short texts are compared inside the write that happens anyway.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local, as the messages concerned are. The record belongs to the machine that received the message.
- **External surfaces.** No stored field, no setting and no answer of the program to the outside changes. One line is added to the log when a newer record is left standing: the first eight characters of the conversation id, no text and no name.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that saves a conversation record after waiting, the earlier change that keeps the verified signer (#5275), open changes in the same files.
- **Found:** the signer kept since #5275 shows only one of the two starting states. A conversation that never had a signer needs the comparison of peer and session.
- **Differs:** the store already protects two writes at the same moment. It cannot know that a write rests on something read long before.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here and in the record. No code changed.

- **Only agents with one person are covered; what about a team?** On an agent with several people a conversation belongs to one key, and that owner is written once and never replaced (claimOwner in src/threadline/ThreadResumeMap.ts). A message of a different agent is moved to a conversation of its own before any session is started. So the conversation cannot go to a different owner while a start is running, which is the case repaired here. The record now gives this reason instead of only leaving the case out.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The comparison runs after the start, whichever framework was started.

## Member: A project list goes by the last message

### Summary of the change

Harm. In a list of projects about a third showed an old date, although somebody had written in most of their topics that same day. The date was that of the record, and the owner reads it as standstill. Seen once, in a test on December 25.
Smallest change. The full guide row for this question says: never show the date of a record; only the last message counts, and only from seven days on.
Left out. A new route that delivers the dates with the projects, a change to the records or to the Work page, and the short row, which has no room and sends the agent to the full one.

### Decision-point inventory

No decision in the program. The guide names the source for "when was there last a message" and forbids one misleading date.

### 1. Over-block

Nothing is blocked.

### 1b. Simplest robust route

Say in the row which date counts. Keep.
A route that delivers the dates together with the projects. Cut: the date is already served, and a new route would be a fourth place to keep right.
Update every record when somebody writes. Cut: a loop that writes records only for a date.
No date at all. Cut: the owner decides which projects to start again, and a month of silence helps the owner decide.

### 2. Under-block

The conversation list holds the newest 200 conversations; an older or unknown topic has no entry, and the row says that this means no date. A machine that does not answer can hold a newer message. The row asks for one line that names it. An agent that reads only the short row does not get this rule; the short row sends it to the full one.

### 3. Level-of-abstraction fit

The full form exists for how to read the sources. The short row stays as it is.

### Framework generality

The guide is the same for every framework. The conversation list also holds conversations without Telegram.

### 4. Signal and authority

No authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment by a model.

### 5. Interactions

The route exists and is read only. The full row stands in the reference file, not in the core guide, so the core does not grow. A reference file is cut into a further part above 40,000 characters; tests/unit/claude-md-reference-layout.test.ts holds that.

### 6. External surfaces

What the owner reads after asking for the projects. The access of other people does not change.

### 7. Multi-machine posture

The dates come from all machines of the agent (scope=pool). A machine that does not answer is named by the route.

### 8. Rollback cost

Revert the commit. The next update writes the older row again. No stored data.

### Installed agents

The update writes the reference files anew from the template, so no step of its own is needed; tests/unit/migrate-initiative-registry-row.test.ts holds this for the same row. Agents that chose the layout "full" keep the older row until their guide is renewed.

### Conclusion

Tier 1. One row in its full form, reversible with one revert.

### Class-Closure Declaration

No self-triggered action and no agent-authored artifact that the program runs. The new case holds the rule in the row.

### Evidence pointers

tests/unit/initiative-discoverability.test.ts: the full row forbids the date of the record and names the last message. On the old code exactly this case fails.
The same file: the case for the three places now also fails when the project records alone are missing; before, the longer address of the Work page hid that.

### Seen before

- **Searched:** the lookup table, its tests, open and recent changes on the guide.
- **Found:** two changes of December 25 on the same row, for the names of the topics and for the three places.
- **Differs:** those settled which projects are in the list and what they are called. This one settles which date is shown.

### Constitution check

The change serves the standard Registry First: the guide must name the source that fits the question.
One run on this record on December 25, completed, 112 rules, three possible violations.

- **Verify the state.** A machine that does not answer can hold a newer message. Corrected: the agent names such a machine in one line.
- **Judgment within floors.** Seven days are a plain limit, not judged for each project. Kept: it only decides whether a date is shown, and the row says that silence does not mean standstill.
- **Migration parity.** Agents that chose the layout "full" keep the older row. That layout is a choice of the owner against the rewriting of the guide.

### Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations), who did not write the change

**Verdict:** PASS on the code, by reading (464e335d). Ladder Operations, a session that did not write the change, read the code at e8337af5 and checked the named route on a live server. No type check or test by the reviewer.
