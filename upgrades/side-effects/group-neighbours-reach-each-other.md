# Side-Effects Review — Group: agents on one computer reach each other, and their conversation stays together

**Version / slug:** `group-neighbours-reach-each-other`

**Change class:** correction — corrects: observed: on 25 December 2026 two sends to an agent running on the same machine were refused with "Relay not connected and local delivery unavailable" while it was missing from known-agents.json; a new discovery by hand brought it back; two reports of 25 December 2026 of a refused reply, and the same outcome shown on the same day with the real methods and made-up agents: the second message of one sender on one conversation was moved to a new one, and the reply it asked for was refused — surface: sending a message to an agent on the same machine and the answer to another agent on the same machine

1. **Harm, one per member:** (1) A message to an agent running on the same machine is refused when that agent has dropped out of the list of known agents and no relay is connected. One report of 25 December 2026 with two refused sends; a new discovery by hand brought the agent back. Why the row was missing is not proven, and the repair does not depend on it. (2) A conversation started by an agent on the same machine was stored under its name, and its next message was compared by the key of the sender. The known sender counted as a stranger, was moved to a new, empty conversation, and the reply it asked for was refused. Two refused replies were reported on 25 December 2026; neither is proven to have taken this path, the path itself is shown with made-up agents.
2. **Smallest change:** (1) Before the refusal the route asks that one neighbour once afresh, for at most five seconds. If it answers, it gets an ordinary fresh row and the usual lookup and checks go on. (2) The key of the verified signature that starts a conversation is kept with it. From then on a message on this machine stays in it only with the same verified key. A conversation without a kept key is compared as before.
3. **Left out:** (1) How a discovery saves its rows, the heartbeat, every other row, the words of the refusal, the way over the relay, nicknames, names with a prefix, fingerprints and sends that carry a credential. (2) Messages over the relay, memory privacy, conversations from before this change, the check whether an answer belongs to a message on record, and who may write to this agent.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One question of at most five seconds, only where the send was refused at once before | group-neighbours-reach-each-other.md | upgrades/side-effects/neighbours-reach-each-other.eli16.md |
| The verified key that started a conversation is kept with it and alone decides who stays in it | group-neighbours-reach-each-other.md | upgrades/side-effects/neighbours-reach-each-other.eli16.md |

Both members change src/server/routes.ts, in different routes far apart (the message that comes in from an agent on the same machine, and the message that goes out to one); git joins them without a conflict. All other files belong to one member each. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** Nothing new is refused for a missing neighbour; a refusal can come up to five seconds later. In a conversation that a signed message started, a later local message without a verified signature is moved, also where its name alone would have matched before.
2. **Under-block:** A neighbour that is just restarting, and one whose name is shared by two running agents, are refused as before. Rows can still be lost; the next send brings them back. Where the signature check is off nothing changes, and a conversation from before this change can still be moved once. Starts and handovers at the same time are not put in order.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members: they share src/server/routes.ts, but no route and no function. A discovery or heartbeat that runs at the same time can still write its older list over the new row; the next send asks again. The reply check, the claim that stops a second answer, memory privacy and the relay are not touched; an older version keeps the one optional field it does not know.
6. **External surfaces:** A send that was refused before arrives if the neighbour answers; one ordinary row may be added to the list of known agents; The second message of another agent comes with what was said before, and the reply to it goes through.
7. **Multi-machine posture:** both are about agents on one machine. On a machine that could have forwarded the send, a neighbour that answers now gets it directly; without an answer it is forwarded as before, up to five seconds later.
8. **Rollback cost:** revert the commit, or one member's files. No migration: a row that was added is an ordinary one, and an older version keeps the one optional field it does not know.

## Framework generality

No difference: both steps run in the server before any claude-code, codex-cli or gemini-cli session is involved.

## Self-action

unbounded-self-action: no timer or job is added. A send asks at most one question, for at most five seconds, and sends of the same name at the same time share it.

## Tests

- The missing neighbour: without the repair exactly the ten planned cases of 188 fail; with it, joined with main, 2,180 of 2,180 cases of 105 files pass (1,063 unit, 871 integration, 246 end to end), none skipped.
- The signed message: without the repair exactly the nine planned cases of 27 fail; with it, joined with main, 2,389 cases of 130 files pass (1,228 unit, 851 integration, 310 end to end); one more is switched off in main itself.

## 6b. Operator-surface quality

No new button and no new text.

## 6c. Delight the user

Two agents that work side by side do not lose each other.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A send asks its neighbour at most once and waits at most five seconds; the kept key adds nothing that repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 25 December 2026, all six runs completed; every point is answered in the member's record: five runs for the missing neighbour, two possible points in the last one, one run for the signed message, three possible points.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A running neighbour missing from the list is asked again before a send is refused

- **Harm:** a message to an agent running on the same machine is refused when that agent has dropped out of known-agents.json and no relay is connected. One report of 25 December 2026, 23:29 UTC, version 1.3.2568, with two refused sends; a new discovery by hand brought the agent back. A discovery saves only the agents that answered it, so one missed answer removes a row; that this happened in the reported case is not proven, and the repair does not depend on it.
- **Smallest change:** before the refusal, the route asks that one neighbour once afresh. If it answers, it gets an ordinary fresh row and the usual lookup and checks go on.
- **Left out on purpose:** how a discovery saves its rows, the heartbeat, every other row, the words of the refusal, the way over the relay, nicknames, names with a prefix, fingerprints and sends that carry a credential.

### Summary of the change

AgentDiscovery gets discoverOne, which asks one running agent and saves its row as unverified, and askMissingNeighbour, which says when to ask, shares one question between sends of the same name and stops after 5 seconds. routes.ts calls it before the lookup. Tier 1, the lightest of the review levels: one more question before a refusal, undone by a revert.

### Decision-point inventory

One, a fixed rule: ask only when exactly one other running agent has this name, and look again before saving. It allows nothing by itself; the existing checks of the send follow.

### 1. Over-block

None. Nothing new is refused.

### 2. Under-block

A neighbour in the middle of a restart, and one whose name is shared, are refused as before.

### 3. Level-of-abstraction fit

Simplest sound route: the discovery class, which is the only writer of known-agents.json. The route only says that a plain name has no other way.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the send runs in the server, before any session is involved.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A pass of the discovery or the heartbeat running at the same time can still write its older list over the new row; the next send asks again. The send itself reads the row directly after it was saved. A warm reply by name is checked earlier and is not changed. If the answer comes after the 5 seconds, its row may still be saved, for the next send.

### 6. External surfaces

POST /threadline/relay-send, only in the case that was refused before. No new route, field or answer. One ordinary row may be added to known-agents.json.

### 7. Multi-machine posture

The question goes only to an agent on the same machine, named by the registry of that machine. On a standby that could have forwarded the send, a neighbour that answers now gets it directly instead of through the holder, just as it does today when its row is there. If it does not answer, the send is forwarded as before, up to 5 seconds later. Nothing is shared between machines.

### 8. Rollback cost

Revert the commit. A row that was added is an ordinary one and needs no repair.

### Conclusion

A running neighbour gets one more chance before the refusal. If it answers in time, its fresh row is saved, and the usual lookup and health check decide about the send. Without a row at that moment the send goes on as before: forwarded by a standby, otherwise refused. The real send route of both versions with a made-up neighbour and a made-up home on 25 December 2026. Before: refused in all cases. After: the message arrives once; two sends at the same time both arrive after one fresh question; a silent neighbour is refused after 5 seconds with the same words. Two agents of one name, a stopped one, an unknown name, a name with a prefix, a fingerprint, an error answer and a connected relay give the same answer in both versions.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The 5 seconds are the limit the discovery already gives every health question; the sender is waiting meanwhile, and the next send asks again. No loop and no retry: at most one question for a send, shared by sends of the same name at the same time, with a limit of 5 seconds.

### Evidence pointers

tests/unit/threadline/AgentDiscovery.test.ts, tests/integration/threadline/relay-send-missing-neighbour.test.ts, tests/e2e/threadline/relay-send-missing-neighbour-alive.test.ts; five older tests get their own registry through tests/setup/own-registry.ts. The real send route of both versions with a made-up neighbour and a made-up home on 25 December 2026. Before: refused in all cases. After: the message arrives once; two sends at the same time both arrive after one fresh question; a silent neighbour is refused after 5 seconds with the same words. Two agents of one name, a stopped one, an unknown name, a name with a prefix, a fingerprint, an error answer and a connected relay give the same answer in both versions.

### Seen before

- **Searched:** every writer and reader of known-agents.json, every caller of the discovery, the send route, the tests, open pull requests and waiting changes.
- **Found:** AgentDiscovery.verifyAgent also asks a single agent, but it saves the row as active and verified after a check of the length of the key only. It is not used here.
- **Set aside:** keeping the row of a silent neighbour. It would need a mark on the row, a change to the heartbeat and a second check of the identity.
- **Differs:** no waiting change touches the discovery or this place in the route.

### Constitution check

Five completed runs on 25 December 2026, 112 standards each. Four were on earlier texts: two led to more careful wording of the conclusion, and after the third the case of the standby was said openly. The fifth read the final text and names two possible points, answered here. The code stays.

- **Is a limit of 5 seconds, with one question, a judgment that the code should not make alone (Judgment Within Floors)?** It is the limit the discovery already gives every health question to a neighbour. Before this change there was no question at all: the send was refused, or forwarded by a standby, at once. Nobody is refused who was reached before. A sender is waiting for the answer meanwhile, so a longer or repeated wait has a price for every silent neighbour. The next send asks again.
- **May a standby hand the message over directly without proving that it owns the conversation (Ownership-Gated Side Effects)?** That is today's rule for every send by name to a neighbour that has a row: the local way comes first, on a standby too. This change only gives the neighbour its missing row back and adds no new way. Who owns the conversation is decided by the receiver, as the design paper says under "Multi-machine posture".

### Second-pass review

**Reviewer:** No Security Stalls (non-author), code reading of 4d3c70f0 on 25 December 2026, carried over to 6af27126 after reading the difference; the tested head 529fcd4d differs from that only in one test and one comment (no change in src). Increasing Throughput read the program as well. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. Exactly one other running agent of the name is required, before the question and again after the answer, with name, path and port the same.
2. The row comes from the same function as in a discovery and is "unverified". The list is read again directly before it is saved, so the other rows stay. A list that cannot be read is left alone.
3. A credential, a nickname, a fingerprint, a name with a prefix, a forwarded request and a connected relay do not reach the question.
4. One question per name. The clock of the first sender ends it after 5 seconds for all, also when the answer never finishes. A late failure stays caught.
5. An error in the question cannot reach the send. The lookup, the self check, the "recipient changed" check and the health probe behind it are unchanged.
6. The reader asked for one open sentence: on a standby, a neighbour that answers now gets the message directly instead of through the holder. It stands in the design paper and above.
7. Before the first run a second reading found that older tests with made-up names could have reached a real agent on the test machine. Five test files now use an empty registry of their own.
8. Two tests that read the text of routes.ts, SqliteRegistry-wiring and work-board-wiring, did not run in the green row. They are in the list of the screen run and of the joined run with change 1277, which come before the change is published.

No pictures: nothing on a page changes.

Tier 1. Runtime file: src/threadline/AgentDiscovery.ts, src/server/routes.ts. Test file: tests/unit/threadline/AgentDiscovery.test.ts, tests/integration/threadline/relay-send-missing-neighbour.test.ts, tests/e2e/threadline/relay-send-missing-neighbour-alive.test.ts; five older tests get their own registry through tests/setup/own-registry.ts.

- **Harm removed.** A message to an agent running on the same machine is refused when that agent has dropped out of known-agents.json and no relay is connected. One report of 25 December 2026, 23:29 UTC, version 1.3.2568, with two refused sends; a new discovery by hand brought the agent back. A discovery saves only the agents that answered it, so one missed answer removes a row; that this happened in the reported case is not proven, and the repair does not depend on it.
- **Smallest change.** Before the refusal, the route asks that one neighbour once afresh. If it answers, it gets an ordinary fresh row and the usual lookup and checks go on.
- **Left out on purpose.** How a discovery saves its rows, the heartbeat, every other row, the words of the refusal, the way over the relay, nicknames, names with a prefix, fingerprints and sends that carry a credential.
- **Over-block and under-block.** Over-block: none, nothing new is refused. Under-block: a neighbour that is restarting is not in the registry and is still refused; rows can still be lost, and the next send brings them back.
- **Failure.** No answer, an error answer, another protocol, a registry that changed meanwhile or a list that cannot be read: nothing is saved, and the send is refused with the same words as before.
- **Does the server wait?** Yes, one, at most 5 seconds, and only where the send was refused at once before: a plain name without a row, no relay connected, exactly one running agent of that name in the registry of the machine.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The question goes only to an agent on the same machine, named by the registry of that machine. On a standby that could have forwarded the send, a neighbour that answers now gets it directly instead of through the holder, just as it does today when its row is there. If it does not answer, the send is forwarded as before, up to 5 seconds later. Nothing is shared between machines.
- **External surfaces.** POST /threadline/relay-send, only in the case that was refused before. No new route, field or answer. One ordinary row may be added to known-agents.json.
- **Rollback.** Revert the commit. A row that was added is an ordinary one and needs no repair.

### Seen before

- **Searched:** every writer and reader of known-agents.json, every caller of the discovery, the send route, the tests, open pull requests and waiting changes.
- **Found:** AgentDiscovery.verifyAgent also asks a single agent, but it saves the row as active and verified after a check of the length of the key only. It is not used here.
- **Set aside:** keeping the row of a silent neighbour. It would need a mark on the row, a change to the heartbeat and a second check of the identity.
- **Differs:** no waiting change touches the discovery or this place in the route.

### Constitution check

Five completed runs on 25 December 2026, 112 standards each. Four were on earlier texts: two led to more careful wording of the conclusion, and after the third the case of the standby was said openly. The fifth read the final text and names two possible points, answered here. The code stays.

- **Is a limit of 5 seconds, with one question, a judgment that the code should not make alone (Judgment Within Floors)?** It is the limit the discovery already gives every health question to a neighbour. Before this change there was no question at all: the send was refused, or forwarded by a standby, at once. Nobody is refused who was reached before. A sender is waiting for the answer meanwhile, so a longer or repeated wait has a price for every silent neighbour. The next send asks again.
- **May a standby hand the message over directly without proving that it owns the conversation (Ownership-Gated Side Effects)?** That is today's rule for every send by name to a neighbour that has a row: the local way comes first, on a standby too. This change only gives the neighbour its missing row back and adds no new way. Who owns the conversation is decided by the receiver, as the design paper says under "Multi-machine posture".

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the send runs in the server, before any session is involved.

## Member: A signed message on this machine keeps its conversation

- **Harm:** another agent on the same machine writes to this agent and starts a conversation. This agent keeps the other one under its NAME. The next message is compared by the key of the sender. Name and key differ, so the known sender counts as a stranger and the message is moved to a new, empty conversation. The session is told to answer there, but nothing is on record there, so the answer it was told to send is refused, and what was said before is missing. Two refused replies were reported on 25 December 2026. Neither is proven to have taken this path; the path itself is shown with made-up agents.
- **Smallest change:** when a message with a verified signature starts a conversation, the key that signed it is kept with that conversation, beside the name. From then on a message on this machine stays in it only with the same verified key; its name alone no longer opens it, also when the session has long ended. A conversation without a kept key is compared as before.
- **Left out on purpose:** messages over the relay, memory privacy, conversations from before this change, the check whether an answer belongs to a message on record, and who may write to this agent.

### Summary of the change

src/server/routes.ts hands the fingerprint of the verified signature to the router. src/threadline/ThreadlineRouter.ts keeps it when a local message starts a session, and from then on lets a local message stay by that fingerprint alone. It reads the kept key from the stored record itself, so it also counts when session and transcript are gone. src/threadline/ThreadResumeMap.ts and src/threadline/ConversationStore.ts carry the one optional field localSignerFingerprint and drop it when the conversation passes to somebody else. Tier 1.

### Decision-point inventory

One: whether a later message may stay in a conversation. Where a key is kept, it is decided by comparing two fingerprints that both come from a verified signature on this machine. Elsewhere the comparison is the old one.

### 1. Over-block

One: in a conversation that a signed message started, a later local message without a verified signature is moved, also where its name alone would have matched before. If the signature check is switched off later, such conversations are moved too.

### 2. Under-block

Where the signature check is off, nothing changes. A conversation from before this change has no kept key and is compared as before, so its next message can still be moved. A conversation that begins on this machine and goes on over the relay is still moved. Concurrent starts and handovers are not serialized by this change.

### 3. Level-of-abstraction fit

Simplest sound route: the router, where the comparison was wrong. The route only passes on what it has proven already.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The comparison runs before any framework is started.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The reply check, the claim that stops a second answer, memory privacy and the relay are not touched. On an agent with several people the conversation already belonged to the key and stays as it is.

### 6. External surfaces

The conversation record has one more optional field. Only the start of a session can set it. It is in no answer of the program to the outside; a case checks the list of conversations. An older version keeps a field it does not know: the record is read and written as a whole in src/threadline/ConversationStore.ts, and a case shows it.

### 7. Multi-machine posture

Machine-local, as the messages concerned are. The kept key belongs to the conversation record of the machine that received the message.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The change lets in only a sender whose key is proven twice, at the start and now. On 25 December 2026, with made-up agents: before the change the second message of the same sender was moved and its reply refused. With the change it stays and the reply passes the check. Another signer, a message without a signature and a message over the relay do not get into the conversation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The change adds nothing that repeats and nothing that is sent by itself.

### Evidence pointers

tests/integration/threadline/local-signer-keeps-its-thread.test.ts, tests/unit/ThreadlineRouter-anti-hijack.test.ts, tests/unit/ThreadResumeMap-local-signer.test.ts. On 25 December 2026, with made-up agents: before the change the second message of the same sender was moved and its reply refused. With the change it stays and the reply passes the check. Another signer, a message without a signature and a message over the relay do not get into the conversation.

### Seen before

- **Searched:** every way a message from another agent starts a session, the three places that change the conversation id, who reads the stored owner, the earlier repair of refused replies, open changes in the same files.
- **Found:** the earlier repair (#5192) corrected the comparison with the newest message, not the move. The stored owner field decides memory privacy, so it is not used here. Comparing names was proposed and refused, because a stored name does not prove who started a conversation.
- **Differs:** the tests so far put the owner in by hand, as a key. None let the program store it itself and then sent a second message.

### Constitution check

One completed run on 25 December 2026, 112 standards, three possible points, answered here; the code stays. The run read this record at 20:33 Pacific. Afterwards the rule was made narrower on Identity's word (the kept key alone decides, and it is dropped at a handover) and the record was corrected to match.

- **Always a Multi-Machine Entity.** The messages concerned are written by one agent and received by another on the same machine, over a route that only exists there. The kept fingerprint is what that machine itself verified, so another machine could not vouch for it. Messages between machines go over the relay, which already keeps a conversation by the sender's key and is not changed.
- **An Instar Agent Always Serves a Team.** On an agent with several people the conversation already belongs to the sender's key, and what may be seen there is decided by memory privacy. That decision comes first and does not read the new field. A case covers it. The new comparison gives no permission: it only decides which conversation a message joins that was accepted already.
- **Simplest Robust Route.** Simplest robust route: extend the one comparison that was wrong with one stored text. Start: the field is set only when a local message with a verified signature starts a session. End: it is dropped for good when anybody else starts the conversation afresh or this agent hands it on. Limit: while it is there it alone decides for local messages, it is never replaced and never read from a directory of names. A comparison of names would have been shorter, but a stored name proves nothing, so it was refused.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole source difference at 988a05dc. Identity, which did not write it either, read the source, the cases and the texts.

**Verdict:** pass on the code at 988a05dc, by reading, on 25 December 2026. The runs are judged separately.

What the reading changed before the pass:

1. A thread with a kept signer is decided by the verified signer alone. The first version let the old comparison by name count beside it.
2. When the thread passes to another agent, the kept signer is dropped for good. Writing the same signer's key in place of its name is no handover.
3. Only the start of a session can set the signer, as an argument of its own. A stored entry neither shows nor brings one.
4. The check reads the stored record itself. It therefore holds before the history is loaded, also when session and transcript are gone.
5. An older case about a stranger's thread compared two arguments of a call that now has three. It compares the thread id alone and can fail again.

Known limit: concurrent starts and handovers are not serialized by this change.

Tier 1. Runtime file: src/threadline/ThreadlineRouter.ts, src/threadline/ThreadResumeMap.ts, src/threadline/ConversationStore.ts, src/server/routes.ts. Test file: tests/integration/threadline/local-signer-keeps-its-thread.test.ts, tests/unit/ThreadlineRouter-anti-hijack.test.ts, tests/unit/ThreadResumeMap-local-signer.test.ts.

- **Harm removed.** Another agent on the same machine writes to this agent and starts a conversation. This agent keeps the other one under its NAME. The next message is compared by the key of the sender. Name and key differ, so the known sender counts as a stranger and the message is moved to a new, empty conversation. The session is told to answer there, but nothing is on record there, so the answer it was told to send is refused, and what was said before is missing. Two refused replies were reported on 25 December 2026. Neither is proven to have taken this path; the path itself is shown with made-up agents.
- **Smallest change.** When a message with a verified signature starts a conversation, the key that signed it is kept with that conversation, beside the name. From then on a message on this machine stays in it only with the same verified key; its name alone no longer opens it, also when the session has long ended. A conversation without a kept key is compared as before.
- **Left out on purpose.** Messages over the relay, memory privacy, conversations from before this change, the check whether an answer belongs to a message on record, and who may write to this agent.
- **Over-block and under-block.** The kept key is never replaced by another. If somebody else starts the conversation afresh, or this agent hands it on to another agent, the key is dropped for good, so the first sender does not get into what is no longer theirs. Saving the same thing again changes nothing. Writing the key of the same sender in place of the name is no handover.
- **Failure.** If no key is kept, the message is compared as before this change. If a key is kept and the message carries no verified signature, it gets a conversation of its own.
- **Does the server wait?** None. One text is compared with another.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local, as the messages concerned are. The kept key belongs to the conversation record of the machine that received the message.
- **External surfaces.** The conversation record has one more optional field. Only the start of a session can set it. It is in no answer of the program to the outside; a case checks the list of conversations. An older version keeps a field it does not know: the record is read and written as a whole in src/threadline/ConversationStore.ts, and a case shows it.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every way a message from another agent starts a session, the three places that change the conversation id, who reads the stored owner, the earlier repair of refused replies, open changes in the same files.
- **Found:** the earlier repair (#5192) corrected the comparison with the newest message, not the move. The stored owner field decides memory privacy, so it is not used here. Comparing names was proposed and refused, because a stored name does not prove who started a conversation.
- **Differs:** the tests so far put the owner in by hand, as a key. None let the program store it itself and then sent a second message.

### Constitution check

One completed run on 25 December 2026, 112 standards, three possible points, answered here; the code stays. The run read this record at 20:33 Pacific. Afterwards the rule was made narrower on Identity's word (the kept key alone decides, and it is dropped at a handover) and the record was corrected to match.

- **Always a Multi-Machine Entity.** The messages concerned are written by one agent and received by another on the same machine, over a route that only exists there. The kept fingerprint is what that machine itself verified, so another machine could not vouch for it. Messages between machines go over the relay, which already keeps a conversation by the sender's key and is not changed.
- **An Instar Agent Always Serves a Team.** On an agent with several people the conversation already belongs to the sender's key, and what may be seen there is decided by memory privacy. That decision comes first and does not read the new field. A case covers it. The new comparison gives no permission: it only decides which conversation a message joins that was accepted already.
- **Simplest Robust Route.** Simplest robust route: extend the one comparison that was wrong with one stored text. Start: the field is set only when a local message with a verified signature starts a session. End: it is dropped for good when anybody else starts the conversation afresh or this agent hands it on. Limit: while it is there it alone decides for local messages, it is never replaced and never read from a directory of names. A comparison of names would have been shorter, but a stored name proves nothing, so it was refused.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The comparison runs before any framework is started.
