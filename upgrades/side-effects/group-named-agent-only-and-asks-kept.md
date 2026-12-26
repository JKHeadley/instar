# Side-Effects Review — Group: a message reaches exactly the agent you name, and what you ask for is recorded without a team

**Version / slug:** `group-named-agent-only-and-asks-kept`

**Change class:** correction — corrects: observed: on 25 December 2026 three groups of repeated corrections became lasting preferences for the first time, and all three were written in the words of the earliest message, one of them about something long over; on 25 December 2026, reading the send route and the relay client showed that an address made of a name and the beginning of a fingerprint ignores that beginning when only one known agent has the name, and takes the first of several that fit; no real case is known; on 25 December 2026 the follow-up of projects could not write its new records on any computer, because one computer still ran an older version; on 25 December 2026 the list of requests of an agent without a team record was empty, while messages of its owner had been noted since 19 November with the reason "no-requester" — surface: the sentence, summary and confidence of a learned preference and sending a message to another agent and the version question of project follow-up, which an owner can answer for one named computer until a stated time and the list of requests and their daily review

1. **Harm, one per member:** (1) On 25 December 2026 three groups of repeated corrections became lasting preferences for the first time. All three sentences were poor, because each took the words of its earliest message; one spoke of something long over. They were rewritten by hand. (2) A message addressed with a name and the beginning of a fingerprint can go to another agent than the one named: with one known agent of the name the beginning is ignored, with several that fit the first is taken. Found by reading the code on 25 December 2026; no real case is known. (3) Project follow-up writes some kinds of records only when every computer of the agent can read them. On 25 December 2026 one computer still ran an older version and could not be updated for days, so the new records were written nowhere. (4) On an agent without a team record the server does not know who the owner is, so no request is ever made of the owner's messages. On 25 December 2026 that list was empty, while messages since 19 November were waiting.
2. **Smallest change:** (1) The sentence, the summary and the confidence come from the newest message of the group; the key stays that of the earliest. If any sentence of the group loosens a rule, the whole group goes to the owner for approval. (2) The send route and the relay client both require exactly one agent that fits; otherwise the send is refused before anything is recorded or sent. (3) One optional list in the settings of project follow-up, empty by default: an entry names one computer and an end time, and until then this computer is left out of the version question. (4) The owner is taken from the same place as on the Work Board when there is no team record. One pass over the message log after a start rescues at most ten old messages a step, and requests made only of such messages never cause a letter.
3. **Left out:** (1) How corrections are grouped, how often they must come, corrections about faults of the program, and what is stored. The same words said again later do not make an old message the newest. (2) Names without a prefix, full fingerprints, nicknames that fit, how the lists of agents are filled, and the message one machine hands to another. (3) The shared list of computers, the conversations and every other kind of shared record. Nothing is sent to the outdated computer, and no entry is made by this change. (4) How a sender is proven, new messages, the letters about current requests and the owner where a team record exists. Old messages of Slack and of the app are not tried again.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The sentence, summary and confidence come from the newest message of the group, and one rule-loosening sentence sends the whole group to approval | group-named-agent-only-and-asks-kept.md | upgrades/side-effects/named-agent-only-and-asks-kept.eli16.md |
| Exactly one known agent must fit the name and the prefix, otherwise the send is refused | group-named-agent-only-and-asks-kept.md | upgrades/side-effects/named-agent-only-and-asks-kept.eli16.md |
| A computer named in the settings with an end time is left out of the question whether all can read the new records | group-named-agent-only-and-asks-kept.md | upgrades/side-effects/named-agent-only-and-asks-kept.eli16.md |
| The owner is recognised without a team record, and older messages are caught up in small steps without a letter to anyone | group-named-agent-only-and-asks-kept.md | upgrades/side-effects/named-agent-only-and-asks-kept.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen on a running agent, in a report or by reading the program, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed for the address; the learning loop keeps its present switch, the exception for an absent computer goes with its entry, and the list of requests has its present switch. A revert removes each.

## Side-effects questions

1. **Over-block:** A group with one sentence that only looks like a loosened rule now waits for approval. A single known agent of the name whose fingerprint does not fit is refused, and so are two that fit and a list that cannot be read; the full fingerprint is accepted at once. For the absent computer nothing new is held back. An old request that still matters gets no letter until a new message mentions it; it can be read in the list.
2. **Under-block:** A loosened rule in words the existing check does not know passes as before. A short prefix that by chance fits only the wrong agent is still accepted. Until the end time the named computer does not see the new kinds of records; that is what the entry asks for. A new message that is wrongly taken to be about an old request makes that request current, and it can be written about once.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Preferences of several machines are joined by the key, which is unchanged. Nicknames are asked first, as before; a paired agent keeps its own check in the send route. The older kinds of records are still written as before; the named computer asks for the missing records after its update. A message forgotten by its writer is not brought back, and the catch-up of new messages keeps its own place in the log.
6. **External surfaces:** A learned preference shows the newest sentence, and an approval request the summary of the sentence that needs it; The send route answers 409 for an address that does not name exactly one agent, and 503 with the way to go on where another machine would have to send it; One new optional setting with a computer and an end time; no page and no message changes; The list of requests and its summary page show entries on an agent without a team; no new route or setting.
7. **Multi-machine posture:** an address with a fingerprint prefix that no nickname and no pairing settles is no longer handed to another machine, so machines with different versions behave alike; each machine learns from its own list of corrections, and the key that joins equal preferences is unchanged; the entry for an absent computer works only on the computer whose settings hold it, and every updated computer reads both the older and the new records; each computer looks only at old messages it noted itself, and one with an older version that leads the review could still write about them.
8. **Rollback cost:** revert the commit, or one member's files. No migration. Old messages that were recognised stay so after a revert, and an earlier version would write letters about them; to avoid that, switch the request list off first. The setting for an absent computer is optional and empty.

## Framework generality

The send runs in the server before any session is involved, the learning loop reads stored corrections, the list of requests reads the message logs, and the version question of project follow-up compares computers; none of them makes a difference between claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The learned preference: joined with main all 145 cases of 13 files pass (111 unit, 18 integration, 16 end to end), none skipped; without the change exactly four of 30 cases fail, as planned.
- The agent address: joined with main all 1,923 cases of 103 files pass (1,350 unit, 464 integration, 109 end to end), none skipped; without the change exactly 23 of 172 cases fail, as planned.
- The absent computer: joined with main all 722 cases that ran in 59 files pass (643 unit, 39 integration, 40 end to end); six more are switched off in main itself. Without the change the one planned case fails.
- The recorded requests: joined with main all 540 cases of 24 files pass (491 unit, 26 integration, 23 end to end), none skipped; without the change exactly fifteen of 32 cases fail, as planned.

## 6b. Operator-surface quality

No new button and no new page.

## 6c. Delight the user

A message cannot go to a namesake by mistake, what an agent has learned stands in the words its owner used last, project follow-up goes on while one computer waits for its update, and an owner finds what they asked for in the list.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A refused address is not tried again as a plain name, the learning loop keeps its present rhythm and ceiling; the look at old messages runs in the present catch-up step, reads the log once after a start, takes at most ten a step and stops for the day when half of the daily budget is used; the exception for an absent computer ends by itself at its stated time.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 25 December 2026, all eight runs completed; every point is answered in the member's record: one run for the learned preference, five points, one of which changed the text, three runs for the agent address, the last with three points, answered in the record, one run for the absent computer, three points, answered in the record, three runs for the recorded requests, the last with seven points, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A learned preference is written in your newest wording

- **Harm:** On 25 December 2026 an agent turned three groups of repeated corrections into lasting preferences for the first time. All three groups were right. All three sentences were poor, because each took the words of its earliest message; one spoke of a rehearsal that was long over. They had to be rewritten by hand.
- **Smallest change:** When a group becomes a preference, take the sentence, the summary and the confidence from its newest message. The key stays that of the earliest message. If any sentence of the group relaxes a rule, the whole group goes to you for approval.
- **Left out on purpose:** How corrections are grouped, how often and on how many days they must come, the order in which a group is closed, corrections about faults of the program, the wait after a refusal and everything stored about corrections stay as they are. The same words said again later do not make an old message the newest; that is recorded here and not changed.

### Summary of the change

In CorrectionLoopDriver.route, user-preference groups take learning, scrubbedSummary and llmConfidence from the last cluster record; the dedupeKey stays that of the first. matchesPolicyRelaxation runs over every record of the group, and one match routes the whole group to attention with the summary of the matching record.

### Decision-point inventory

The newest message is the one recorded last. If the same words come again later, the old record is only counted up and does not become the newest.

### 1. Over-block

A group with one sentence that only looks like a relaxed rule now waits for your approval, although the first sentence was harmless. That is the careful side, and you decide.

### 2. Under-block

A relaxed rule in words the existing check does not know passes as before. The check itself is unchanged.

### 3. Level-of-abstraction fit

Simplest sound route: The change stands where the group becomes a preference. Grouping and counting in the analyzer are not touched.

### Framework generality

A preference is read at the start of every conversation. If it speaks in old words, the agent follows something you no longer mean.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Preferences of other machines are joined by the key, which is unchanged. A retired group is closed before anything is written, as before.

### 6. External surfaces

The words of a learned preference and the summary in an approval request. No new page, address or setting.

### 7. Multi-machine posture

Each machine learns from its own list of corrections, as before. Nothing new is sent between machines, and the key that joins equal preferences of several machines is unchanged.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Learned preferences speak in the wording stored last. A sentence that the existing check sees as loosening a rule is never written without approval, wherever it stands in the group. Words the check does not know still pass. Seen on 25 December 2026: three groups learned, three sentences rewritten by hand. In the tests four made-up sentences over two days now give the sentence, the summary and the confidence of the last one, with the key of the first.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The loop learned the right points in the wrong words. The three sentences of 25 December were corrected by hand; the next ones need no hand.

### Evidence pointers

tests/unit/CorrectionLoopDriver.test.ts, tests/e2e/correction-learning-lifecycle.test.ts. Seen on 25 December 2026: three groups learned, three sentences rewritten by hand. In the tests four made-up sentences over two days now give the sentence, the summary and the confidence of the last one, with the key of the first.

### Seen before

- **Searched:** every user of the first message of a group, the end-to-end tests of the learning loop, and open and landed changes in these two files.
- **Found:** the loop itself is the only place that takes words from the first message. The check for sentences that relax a rule also looked only at that one.
- **Changed:** both looks now cover what the group really says.

### Constitution check

One completed run, 112 standards, 5 possible points, answered here; the code stays.

- **Rule 26, verify the state:** right. The conclusion promised more than a check of wording can do. The sentence was corrected; it now says that unknown words still pass.
- **Rules 86 and 10, a check of wording decides:** the check exists and is not changed here. It cannot refuse anything for good; it sends the group to the owner, who decides. Before, it looked at one sentence of the group, now at all.
- **Rule 57, the newest record always wins:** the old rule was the earliest record always wins, and it gave three poor sentences out of three. The newest is the better fixed choice and needs no further model call. The limit of a repeated old sentence is written down.
- **Purpose, sign-off for a short list only:** loosening a safety rule is on that list already, and the approval path is the existing one. A harmless group that waits is the price of not writing a loosened rule by itself.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code. Jev, which knows the learning loop, read the change as well and passed the code. The package reader reads it independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof is the run named in this record, not this reading.

1. The records of a group come sorted by the time they were first written, so the last one is the newest. If the list were empty, the first record is used as before.
2. The key for the preference, for the approval request and for the later check stays that of the earliest record. Nothing stored changes its name.
3. The look for a sentence that loosens a rule now goes over every record. A match sends the whole group to approval, and nothing is written.
4. Corrections about faults of the program still use the earliest record and are never sent to approval by this look.
5. The first version of the tests proved less than it said: the sentences were too different to form one group, and all came on one day. Both were repaired before the run, and the similarity was computed with the program itself.
6. Limit: words said a second time only raise the count of their old record. They do not make it the newest. This is written down as left out.

Tier 1. Runtime file: src/monitoring/CorrectionLoopDriver.ts. Test file: tests/unit/CorrectionLoopDriver.test.ts, tests/e2e/correction-learning-lifecycle.test.ts.

- **Harm removed.** On 25 December 2026 an agent turned three groups of repeated corrections into lasting preferences for the first time. All three groups were right. All three sentences were poor, because each took the words of its earliest message; one spoke of a rehearsal that was long over. They had to be rewritten by hand.
- **Smallest change.** When a group becomes a preference, take the sentence, the summary and the confidence from its newest message. The key stays that of the earliest message. If any sentence of the group relaxes a rule, the whole group goes to you for approval.
- **Left out on purpose.** How corrections are grouped, how often and on how many days they must come, the order in which a group is closed, corrections about faults of the program, the wait after a refusal and everything stored about corrections stay as they are. The same words said again later do not make an old message the newest; that is recorded here and not changed.
- **Over-block and under-block.** More groups can reach you for approval than before, because every sentence is looked at. A group without such a sentence is learned as before.
- **Failure.** If writing the preference or the request fails, the loop behaves as before. A group of one message gives the same result as before.
- **Does the server wait?** No. The change looks through the few messages of one group that are already in memory.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine learns from its own list of corrections, as before. Nothing new is sent between machines, and the key that joins equal preferences of several machines is unchanged.
- **External surfaces.** The words of a learned preference and the summary in an approval request. No new page, address or setting.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every user of the first message of a group, the end-to-end tests of the learning loop, and open and landed changes in these two files.
- **Found:** the loop itself is the only place that takes words from the first message. The check for sentences that relax a rule also looked only at that one.
- **Changed:** both looks now cover what the group really says.

### Constitution check

One completed run, 112 standards, 5 possible points, answered here; the code stays.

- **Rule 26, verify the state:** right. The conclusion promised more than a check of wording can do. The sentence was corrected; it now says that unknown words still pass.
- **Rules 86 and 10, a check of wording decides:** the check exists and is not changed here. It cannot refuse anything for good; it sends the group to the owner, who decides. Before, it looked at one sentence of the group, now at all.
- **Rule 57, the newest record always wins:** the old rule was the earliest record always wins, and it gave three poor sentences out of three. The newest is the better fixed choice and needs no further model call. The limit of a repeated old sentence is written down.
- **Purpose, sign-off for a short list only:** loosening a safety rule is on that list already, and the approval path is the existing one. A harmless group that waits is the price of not writing a loosened rule by itself.

### Framework generality

A preference is read at the start of every conversation. If it speaks in old words, the agent follows something you no longer mean.

## Member: A name with a fingerprint prefix reaches exactly the agent it names

- **Harm:** a message addressed as "name:fingerprint-prefix" can go to another agent than the one named. With one known agent of the name the prefix is ignored, and with several that fit the first one is taken. The send route does it for agents on the same machine, the relay client for all others. Found by reading the code on 25 December 2026; no real case is known.
- **Smallest change:** both places now require exactly one agent that fits. Otherwise the send is refused before anything is recorded or sent. The list is read once for the whole send, and the fingerprint that was found goes to the relay in place of the name.
- **Left out on purpose:** names without a prefix, full fingerprints, prefixes without a name, nicknames that fit, how the lists of agents are filled, what the relay does, and the message one machine hands to another.

### Summary of the change

selectQualifiedTarget picks the one known agent for a name and a prefix, or says why it refuses. routes.ts asks it once, right after the nicknames, and uses the answer for the local way, the holding notice and the relay. findAgentByName in the relay client follows the same rule. Tier 1, the lightest of the review levels: one stricter choice, undone by a revert.

### Decision-point inventory

One, a fixed rule: exactly one agent of the name must have a fingerprint that begins as given. It can only refuse; every later check of the send stays.

### 1. Over-block

Refused from now on: a single known agent of the name with another fingerprint, or with neither a full fingerprint nor a public key; two that fit; one fingerprint at two ports; a list that is there and cannot be read. Also an agent on another machine if a local agent has the same name and does not fit: the sender may have meant either, and the full fingerprint says which. The sender keeps the message and can send it again at once.

### 2. Under-block

A short prefix that by chance fits only the wrong agent is still accepted; the full fingerprint excludes that.

### 3. Level-of-abstraction fit

Simplest sound route: the two places that turn an address into an agent. The checks behind them see only the result.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the send runs in the server, before any session is involved.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The nickname store is asked first, as before. A nickname that does not fit the prefix is set aside, and the new rule decides. A send to a paired agent with the full fingerprint behind the name still has its own check before this one. A plain name that is missing from the list is handled by another change and is not touched.

### 6. External surfaces

POST /threadline/relay-send: answer 409 for an address that does not name exactly one agent, and 503 with the way to go on where another machine would have to send it. No new route, field or stored value. In a team it makes no difference which member the agent works for: the agent sends in its own name, and the rule is the same for all.

### 7. Multi-machine posture

A machine without the relay connection hands its sends to the one that has it. An address with a prefix that no nickname and no pairing settles is no longer handed over: the other machine would count the fingerprint as a nickname, which makes the peer the owner of the thread, and an older version there would resolve the address by the old rule. The sender gets the reason and the way to go on, the full fingerprint, which is handed over as before. So machines with different versions behave alike.

### 8. Rollback cost

Revert the commit. Nothing is stored differently.

### Conclusion

An address with a fingerprint prefix now means one agent, on this machine and through the relay. What does not fit exactly one is refused before anything is recorded or sent, with the reason and the way to go on. No real case is known, so there is no number from before. Every refusal reaches the sender with its reason. The send route and the relay client of both versions were tried with made-up agents on 25 December 2026; the cases stand under evidence.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no retry. A refused address is not tried again as a plain name; the relay client looks into the directory once more, as it did before.

### Evidence pointers

tests/integration/threadline/relay-send-exact-name.test.ts, tests/e2e/threadline/relay-send-exact-name-alive.test.ts, tests/unit/threadline/ThreadlineClient-resolve.test.ts, tests/unit/a2a-cross-machine-route.test.ts. No real case is known, so there is no number from before. Every refusal reaches the sender with its reason. The send route and the relay client of both versions were tried with made-up agents on 25 December 2026; the cases stand under evidence.

### Seen before

- **Searched:** every use of the address in the send route, every caller of resolveAgent, the nickname store, the forward between machines of one agent, the tests, open pull requests and waiting changes.
- **Found:** the same fault in two places, the route and the relay client, so both are repaired together. selectFingerprintTarget already treats rows with the same fingerprint and port as one agent; the same rule is used here.
- **Set aside:** counting the agent that was found as a nickname. It would have been shorter, but a nickname makes the peer the owner of the thread.
- **Differs:** the change before this one in the same route concerns plain names only.

### Constitution check

Three completed runs on the text of 25 December 2026, 112 standards each. The last run named three possible points, answered here; the code stays. The two runs before it named the same points and two that were taken up: the way over an older machine is closed, and the text says what a team member can expect.

- **Is one fingerprint at two ports refused without need?** The list can hold an old address beside the present one. Which of the two is right cannot be seen from the list, so nothing is guessed. Rows with the same fingerprint and the same port count as one agent, as everywhere else in this route.
- **Does a local namesake that does not fit stop a remote agent that would fit?** Yes, on purpose. The sender may have mistyped the prefix of the local agent or may mean the remote one. The full fingerprint says which, and it is accepted at once.
- **Should a refusal leave a trace on this machine?** Nothing was sent, so there is no message to record. The sender gets the refusal with its reason in the same answer and keeps the message. An entry beside the sent messages would look like a message that went out.

### Second-pass review

**Reviewer:** No Security Stalls and Identity and Security Levels (both non-authors), code reading of 0f8eb801 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The first version was not passed: it handed the found fingerprint to another machine, where an older version would have counted it as a nickname and made the peer the owner of the thread. Such an address is now refused there, with the way to go on.
2. The second version was not passed either: a list without agents in it counted as an empty list, and the local way looked at the file a second time. Both are repaired and have their cases.
3. The list is looked at once, before the thread, the record and the claim. The same answer serves the local way, the holding notice and the relay.
4. A pairing that means another agent than the list is refused before a notice or a record.
5. One suggestion for a later change of this place: the refusal on a machine without the relay connection could name the full fingerprint when the agent stood in the list.

Tier 1. Runtime file: src/server/routes.ts, src/threadline/client/ThreadlineClient.ts, src/threadline/backupRoutes.ts. Test file: tests/integration/threadline/relay-send-exact-name.test.ts, tests/e2e/threadline/relay-send-exact-name-alive.test.ts, tests/unit/threadline/ThreadlineClient-resolve.test.ts, tests/unit/a2a-cross-machine-route.test.ts.

- **Harm removed.** A message addressed as "name:fingerprint-prefix" can go to another agent than the one named. With one known agent of the name the prefix is ignored, and with several that fit the first one is taken. The send route does it for agents on the same machine, the relay client for all others. Found by reading the code on 25 December 2026; no real case is known.
- **Smallest change.** Both places now require exactly one agent that fits. Otherwise the send is refused before anything is recorded or sent. The list is read once for the whole send, and the fingerprint that was found goes to the relay in place of the name.
- **Left out on purpose.** Names without a prefix, full fingerprints, prefixes without a name, nicknames that fit, how the lists of agents are filled, what the relay does, and the message one machine hands to another.
- **Over-block and under-block.** Over-block: an address whose prefix was wrong but still arrived, because only one agent had the name, is now refused with the way to go on. The same goes for such an address on a machine without the relay connection. Under-block: a name without a prefix is as open as before.
- **Failure.** If the list of known agents is there and cannot be read, such an address is refused with that reason. Without a list nobody here has the name, and the relay client applies the same rule. If the relay client answers with another fingerprint than the one that was found, nothing is sent. The agent that answers at the listed port must show the same fingerprint, as for paired agents: another one means nothing is sent, none at all means the relay is used.
- **Does the server wait?** None. The list of known agents is read once more for such an address.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A machine without the relay connection hands its sends to the one that has it. An address with a prefix that no nickname and no pairing settles is no longer handed over: the other machine would count the fingerprint as a nickname, which makes the peer the owner of the thread, and an older version there would resolve the address by the old rule. The sender gets the reason and the way to go on, the full fingerprint, which is handed over as before. So machines with different versions behave alike.
- **External surfaces.** POST /threadline/relay-send: answer 409 for an address that does not name exactly one agent, and 503 with the way to go on where another machine would have to send it. No new route, field or stored value. In a team it makes no difference which member the agent works for: the agent sends in its own name, and the rule is the same for all.
- **Rollback.** Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** every use of the address in the send route, every caller of resolveAgent, the nickname store, the forward between machines of one agent, the tests, open pull requests and waiting changes.
- **Found:** the same fault in two places, the route and the relay client, so both are repaired together. selectFingerprintTarget already treats rows with the same fingerprint and port as one agent; the same rule is used here.
- **Set aside:** counting the agent that was found as a nickname. It would have been shorter, but a nickname makes the peer the owner of the thread.
- **Differs:** the change before this one in the same route concerns plain names only.

### Constitution check

Three completed runs on the text of 25 December 2026, 112 standards each. The last run named three possible points, answered here; the code stays. The two runs before it named the same points and two that were taken up: the way over an older machine is closed, and the text says what a team member can expect.

- **Is one fingerprint at two ports refused without need?** The list can hold an old address beside the present one. Which of the two is right cannot be seen from the list, so nothing is guessed. Rows with the same fingerprint and the same port count as one agent, as everywhere else in this route.
- **Does a local namesake that does not fit stop a remote agent that would fit?** Yes, on purpose. The sender may have mistyped the prefix of the local agent or may mean the remote one. The full fingerprint says which, and it is accepted at once.
- **Should a refusal leave a trace on this machine?** Nothing was sent, so there is no message to record. The sender gets the refusal with its reason in the same answer and keeps the message. An entry beside the sent messages would look like a message that went out.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the send runs in the server, before any session is involved.

## Member: One outdated computer no longer holds back project follow-up on the others

- **Harm:** Project follow-up writes some kinds of records only when every computer of the agent can read them. On 25 December 2026 one computer still ran an older version and could not be updated for days. So the new records were written nowhere, and the feature stood still on all the others.
- **Smallest change:** One new list in the settings of project follow-up, empty by default. An entry names one computer and an end time. Until then this computer is left out of the one question whether all can read the new records.
- **Left out on purpose:** The list of computers, the conversations, the moving of conversations and every other kind of shared record stay as they are. Nothing is sent to the outdated computer and nothing is changed there.

### Summary of the change

momentumGateMachines leaves named machines out of the pool that the four version gates read, until the stated time or until all four abilities are advertised. startProjectMomentumForServer wraps the pool once, so no other reader sees the exception.

### Decision-point inventory

If a computer comes back, reports the ability, and later loses it again while the entry is still valid, the exception counts again. So the entry should be taken out after the return.

### 1. Over-block

Nothing new is held back.

### 2. Under-block

Until the end time the named computer does not see the new kinds of records. This is what the entry asks for.

### 3. Level-of-abstraction fit

Simplest sound route: All four questions read the same pool in this one place. The shared list of computers is not touched.

### Framework generality

Several computers of one agent share records. A computer that is away for a known time must not stop the others.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Writing back to the older kinds goes on as before, so the older computer still sees those until the first new record.

### 6. External surfaces

One new optional setting: a list with a computer and an end time. No page and no message changes.

### 7. Multi-machine posture

This is about several computers. The entry works only on the computer whose settings hold it, so it belongs on every computer that writes these records. If one lacks it, that one keeps the older kinds; both kinds are readable by both. A single computer is not affected.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The other computers go on, and the older one catches up after its update. A made-up older reader stopped at record 2 of 23 and stayed there. After its update it asked for the missing ones and had all 23, also those from older files.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The entry carries its own end time, so it cannot be forgotten and stay for ever.

### Evidence pointers

tests/unit/momentum-absent-machines.test.ts, tests/integration/momentum-absence-recovery.test.ts, tests/e2e/momentum-absent-machine-rollback.test.ts. A made-up older reader stopped at record 2 of 23 and stayed there. After its update it asked for the missing ones and had all 23, also those from older files.

### Seen before

- **Searched:** all four questions that hold back new kinds of records, and what an older computer does with a record it does not know.
- **Found:** it stops in this one stream at the last record it understands and asks again from there. The other streams go on. Old records are kept without end.
- **Changed:** one place, through which all four questions go.

### Constitution check

One completed run, 112 standards, 3 possible points, answered here; the code stays.

- **No manual work:** the exception ends by itself at the stated time and as soon as the computer reports the new abilities. Taking the entry out early is only needed if the computer loses an ability again within that time. A mark that remembers the return would have to be stored and kept in step; for an exception of a few days that is more than it is worth.
- **Always several computers, the entry is local:** each computer decides only about its own writing. If one has the entry and another has not, the first writes the new records and the second keeps the older ones; both can read both. So they cannot damage each other. For the full effect the entry belongs on every computer that writes, and this record says so.
- **The outdated computer sees less for a time:** yes, and this is the owner's choice with an end time. It keeps what it has, reads everything else, and gets every missing record after its update. Without the exception nobody would have the new records.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code. Project Momentum read the first version too. The package reader reads it independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof is the run named in this record, not this reading.

1. All four questions go through the one wrapped pool. The shared pool itself is returned unchanged to every other reader.
2. This computer itself is never left out, and neither is one that is not named.
3. An entry needs an exact name and a time with a zone. An impossible date, a bare number or a missing zone gives no exception.
4. The computer counts again at the stated time, when it advertises all four abilities, or when the entry is taken out of valid settings.
5. The older reader stops at the last record it knows, other streams go on, and after its update it gets every missing record, also from rotated files.
6. Limit: a settings file that cannot be read keeps the last state. The way back is therefore a valid file without the entry.

Tier 1. Runtime file: src/server/projectMomentumRuntime.ts. Test file: tests/unit/momentum-absent-machines.test.ts, tests/integration/momentum-absence-recovery.test.ts, tests/e2e/momentum-absent-machine-rollback.test.ts.

- **Harm removed.** Project follow-up writes some kinds of records only when every computer of the agent can read them. On 25 December 2026 one computer still ran an older version and could not be updated for days. So the new records were written nowhere, and the feature stood still on all the others.
- **Smallest change.** One new list in the settings of project follow-up, empty by default. An entry names one computer and an end time. Until then this computer is left out of the one question whether all can read the new records.
- **Left out on purpose.** The list of computers, the conversations, the moving of conversations and every other kind of shared record stay as they are. Nothing is sent to the outdated computer and nothing is changed there.
- **Over-block and under-block.** Nothing is held back that was not held back before.
- **Failure.** If the setting cannot be read, no exception is made. If a settings file becomes unreadable later, the last state that was read stays until the end time.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about several computers. The entry works only on the computer whose settings hold it, so it belongs on every computer that writes these records. If one lacks it, that one keeps the older kinds; both kinds are readable by both. A single computer is not affected.
- **External surfaces.** One new optional setting: a list with a computer and an end time. No page and no message changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** all four questions that hold back new kinds of records, and what an older computer does with a record it does not know.
- **Found:** it stops in this one stream at the last record it understands and asks again from there. The other streams go on. Old records are kept without end.
- **Changed:** one place, through which all four questions go.

### Constitution check

One completed run, 112 standards, 3 possible points, answered here; the code stays.

- **No manual work:** the exception ends by itself at the stated time and as soon as the computer reports the new abilities. Taking the entry out early is only needed if the computer loses an ability again within that time. A mark that remembers the return would have to be stored and kept in step; for an exception of a few days that is more than it is worth.
- **Always several computers, the entry is local:** each computer decides only about its own writing. If one has the entry and another has not, the first writes the new records and the second keeps the older ones; both can read both. So they cannot damage each other. For the full effect the entry belongs on every computer that writes, and this record says so.
- **The outdated computer sees less for a time:** yes, and this is the owner's choice with an end time. It keeps what it has, reads everything else, and gets every missing record after its update. Without the exception nobody would have the new records.

### Framework generality

Several computers of one agent share records. A computer that is away for a known time must not stop the others.

## Member: What an owner asks for is recorded without a team too

- **Harm:** on an agent without a team record the server does not know who the owner is. It notes the owner's messages, but no request is ever made of them: the list of requests is empty. Read on 25 December 2026: messages since 19 November were waiting with the reason "no-requester", the newest from the same evening.
- **Smallest change:** the server uses the same owner key as the Work Board, else the word owner. After a start it goes through the message log once more and tries only the messages that had failed for this one reason, at most ten a step. Requests made only of such old messages stay marked as old: they are recorded and listed, but no session gets a message about them.
- **Left out on purpose:** how a sender is proven, the cursor of the catch-up, new messages, the letters about current requests, the routes, and the owner key where a team record exists. The old messages of Slack and of the app are not tried again; some of the app were waiting.

### Summary of the change

AgentServer.ts takes the owner key from the team record, else from the user registry, else the word owner. IntentCatchUp reads the Telegram log once per start on its own offset and gives rows with a "no-requester" receipt back to IntentIntake.reidentify, which asks identifySource again. IntentReview leaves requests made only of such receipts out of the letters and the drift line. Tier 1, the lightest of the review levels: no new route, no new stored field, undone by a revert.

### Decision-point inventory

One, a fixed rule: a request is old if every message it came from was rescued. It can only keep a letter back, and it keeps old messages away from current requests. Who sent a message is still decided by identifySource alone.

### 1. Over-block

An old request that still matters gets no letter until a new message mentions it. It can be read in the list and on the summary page.

### 2. Under-block

If a new message is wrongly taken to be about an old request, that request becomes current and can be written about once. The same wish can stand in the list twice, once old and once current, because the two are never joined.

### 3. Level-of-abstraction fit

Simplest sound route: the owner key is repaired where it is made, and the silence stands where the letters are chosen.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the server reads the message logs, no session is involved.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judge. Each old message goes once through the model that reads new messages, over the subscriptions and never a paid key: one short call each. The daily review then also checks the old requests; the short one every few hours does not. Together they start no more once half of the day's budget is used, new requests are merged, ranked and checked first, and the old ones take turns.

### 5. Interactions

The rule that caught-up requests wait for the second full review stays as it is. A message forgotten by its writer is not brought back. The catch-up of new rows runs in the same step and keeps its own cursor.

### 6. External surfaces

GET /intent/requests and the summary page now show requests on an agent without a team. No new route or setting. A receipt may now be verified and still carry the reason "no-requester"; the field existed and was allowed before. In a team the owner still comes from the team record, and an old message of a member who has been linked since is recorded for that member, quietly too. The word owner only names a person: it proves nothing and grants nothing. If a team is set up later, requests recorded before keep the requester owner, as on the Work Board.

### 7. Multi-machine posture

Each machine tries only the receipts it wrote itself, from its own log. The mark travels with the receipt, so another machine that leads the review sees it. An older version on another machine does not know the mark: it reads the receipt as verified and, if it leads the review, writes about such requests by its own rule.

### 8. Rollback cost

Revert the commit. Rescued receipts stay verified, and an earlier version would write about them by its own rule: in the trial, 36 letters after the first full review. To avoid that after a revert, switch the feature off first.

### Conclusion

An agent without a team record now records its owner's requests. What was missed is caught up in small steps, and nobody gets a message about it. Before, on 25 December 2026: 0 requests, while messages were waiting. With the repair but without the quiet part, a trial on a copy where every message counts as a request gave 36 letters after the first full review. With the quiet part, a trial with 1,106 made-up messages gave 0 letters and 0 drift lines over three full reviews; one step took 6 ms in the middle and 71 ms at most.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One pass per start that ends at the end of the log. A receipt that was rescued is not tried again; one that still names nobody costs one lookup per start.

### Evidence pointers

tests/unit/intent-alignment-catchup.test.ts, tests/unit/intent-alignment-review.test.ts, tests/e2e/intent-alignment-alive.test.ts. Before, on 25 December 2026: 0 requests, while messages were waiting. With the repair but without the quiet part, a trial on a copy where every message counts as a request gave 36 letters after the first full review. With the quiet part, a trial with 1,106 made-up messages gave 0 letters and 0 drift lines over three full reviews; one step took 6 ms in the middle and 71 ms at most.

### Seen before

- **Searched:** every place that asks who the owner is, every way the review can write to somebody, every reader of the list, the tests, open pull requests and waiting changes.
- **Found:** the Work Board already had the rule for an agent without a team. The review has two ways to write to a session, the letter about stuck requests and the line about focus drift; both would have used the old requests. An old message could also have reached a letter through a current request, by reopening it or by being joined with it; both were seen in a trial and are closed.
- **Set aside:** relying on the existing rule that caught-up requests wait for the second full review. One full review was already on record, so it would not have held anything back. Also set aside: silencing every message that was caught up. That would silence messages that arrive while the server restarts.
- **Differs:** nothing else in progress touches these files.

### Constitution check

Three completed runs on 25 December 2026, 112 standards each. The last one named seven possible points, answered here; earlier points were taken up in the text.

- **Why ten messages a step, and half of the day's budget?** Neither refuses anything: what does not fit waits for the next step or the next day. Ten keeps one step at a few milliseconds on a list of the real size. The half keeps room for what the owner writes today, which is the purpose of the list; old messages have waited for weeks.
- **Is an old request silenced for ever?** Only the letters to sessions are. It stands in the list and on the summary page, and one new message about it makes it current. A judge could guess which old request still matters, but a wrong guess would send letters about settled things; the owner knows it for sure.
- **Why Telegram only?** The rule for new messages covers Telegram, Slack and the app alike. Only the second look at old ones reads the Telegram log, because nearly all waiting messages were there; some of the app were waiting too. For those a second way through the app store would be more code than it helps. The feature itself treats all three alike.
- **Must the owner remember and write again?** No. The old request is in the list and, by its rank, on the daily summary page. Writing again is only the way to have a session chased about it.
- **Two machines with different versions?** An older version does not know the mark and could write about old requests if it leads the review. This lasts only until both have the update.
- **Repeated starts?** A start reads the log at most once, in steps of 30 seconds. A message that names nobody costs one lookup by its key, no model call and no message. A receipt that was rescued is not tried again.
- **Shown on the real page?** A real server is started in the end-to-end case and asked through GET /intent/requests. The trial on a copy used the real list. The look at the installed page is an entry in the list of things owed after the installation, with Claude Builder One as its owner.

### Second-pass review

**Reviewer:** echo-ladder-operations (code), echo-context-budget-layered-summaries (trial on a copy), echo-identity-and-security-levels (sender), all three not the author
**Verdict:** PASS on the code

- Operations read head e7168040 whole on 25 December 2026, 22:48 Pacific. On the head before it, Operations found one way to a letter that was left: an old message could attach to a current request. It is closed, with two cases that fail without it.
- Context Budget read the difference and ran the change on a copy: after three full and three light reviews the old messages caused no letter, no line and no card, also with a finished and an open current request beside them. The same trial does catch the fault on the head before.
- Identity read the one line that names the owner key, on the head before: PASS. That line has not changed since.
- The same wish can stand in the list twice, once old and silent. The reviewers know it and accept it.

Tier 1. Runtime file: src/intentAlignment/IntentCatchUp.ts, src/intentAlignment/IntentIntake.ts, src/intentAlignment/IntentRecords.ts, src/intentAlignment/IntentReview.ts, src/intentAlignment/runtime.ts, src/server/AgentServer.ts. Test file: tests/unit/intent-alignment-catchup.test.ts, tests/unit/intent-alignment-review.test.ts, tests/e2e/intent-alignment-alive.test.ts.

- **Harm removed.** On an agent without a team record the server does not know who the owner is. It notes the owner's messages, but no request is ever made of them: the list of requests is empty. Read on 25 December 2026: messages since 19 November were waiting with the reason "no-requester", the newest from the same evening.
- **Smallest change.** The server uses the same owner key as the Work Board, else the word owner. After a start it goes through the message log once more and tries only the messages that had failed for this one reason, at most ten a step. Requests made only of such old messages stay marked as old: they are recorded and listed, but no session gets a message about them.
- **Left out on purpose.** How a sender is proven, the cursor of the catch-up, new messages, the letters about current requests, the routes, and the owner key where a team record exists. The old messages of Slack and of the app are not tried again; some of the app were waiting.
- **Over-block and under-block.** Over-block: an old request that is still open is not chased until its owner writes about it again. It stands in the list and on the summary page. Under-block: a message that names nobody, or comes from a device the server does not know, stays unproven as before.
- **Failure.** If the log cannot be read, the pass ends and nothing changes; the next start tries again. If the model gives no answer, the message stays pending and the daily review tries it again. When half of the day's budget is used, the pass waits and goes on the next day where it stopped.
- **Does the server wait?** None for a person. Old messages are read again a few at a time, one step every 30 seconds.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine tries only the receipts it wrote itself, from its own log. The mark travels with the receipt, so another machine that leads the review sees it. An older version on another machine does not know the mark: it reads the receipt as verified and, if it leads the review, writes about such requests by its own rule.
- **External surfaces.** GET /intent/requests and the summary page now show requests on an agent without a team. No new route or setting. A receipt may now be verified and still carry the reason "no-requester"; the field existed and was allowed before. In a team the owner still comes from the team record, and an old message of a member who has been linked since is recorded for that member, quietly too. The word owner only names a person: it proves nothing and grants nothing. If a team is set up later, requests recorded before keep the requester owner, as on the Work Board.
- **Rollback.** Revert the commit. Rescued receipts stay verified, and an earlier version would write about them by its own rule: in the trial, 36 letters after the first full review. To avoid that after a revert, switch the feature off first.

### Seen before

- **Searched:** every place that asks who the owner is, every way the review can write to somebody, every reader of the list, the tests, open pull requests and waiting changes.
- **Found:** the Work Board already had the rule for an agent without a team. The review has two ways to write to a session, the letter about stuck requests and the line about focus drift; both would have used the old requests. An old message could also have reached a letter through a current request, by reopening it or by being joined with it; both were seen in a trial and are closed.
- **Set aside:** relying on the existing rule that caught-up requests wait for the second full review. One full review was already on record, so it would not have held anything back. Also set aside: silencing every message that was caught up. That would silence messages that arrive while the server restarts.
- **Differs:** nothing else in progress touches these files.

### Constitution check

Three completed runs on 25 December 2026, 112 standards each. The last one named seven possible points, answered here; earlier points were taken up in the text.

- **Why ten messages a step, and half of the day's budget?** Neither refuses anything: what does not fit waits for the next step or the next day. Ten keeps one step at a few milliseconds on a list of the real size. The half keeps room for what the owner writes today, which is the purpose of the list; old messages have waited for weeks.
- **Is an old request silenced for ever?** Only the letters to sessions are. It stands in the list and on the summary page, and one new message about it makes it current. A judge could guess which old request still matters, but a wrong guess would send letters about settled things; the owner knows it for sure.
- **Why Telegram only?** The rule for new messages covers Telegram, Slack and the app alike. Only the second look at old ones reads the Telegram log, because nearly all waiting messages were there; some of the app were waiting too. For those a second way through the app store would be more code than it helps. The feature itself treats all three alike.
- **Must the owner remember and write again?** No. The old request is in the list and, by its rank, on the daily summary page. Writing again is only the way to have a session chased about it.
- **Two machines with different versions?** An older version does not know the mark and could write about old requests if it leads the review. This lasts only until both have the update.
- **Repeated starts?** A start reads the log at most once, in steps of 30 seconds. A message that names nobody costs one lookup by its key, no model call and no message. A receipt that was rescued is not tried again.
- **Shown on the real page?** A real server is started in the end-to-end case and asked through GET /intent/requests. The trial on a copy used the real list. The look at the installed page is an entry in the list of things owed after the installation, with Claude Builder One as its owner.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the server reads the message logs, no session is involved.
