# Side-Effects Review — Group: a new agent gets its own port, owners hear that reports ended, and checks find every project

**Version / slug:** `group-a-new-agent-gets-its-own-port-and-says-what-is-true`

**Change class:** correction — corrects: observed: during setup on a computer with a second user account a new agent was given a port on which an agent of the other account was already answering, and setup said it had started; on 26 December 2026, read in the source, an agent stopped sending fault reports without a recorded yes, and nothing tells an owner that they were sent before; Codex reads only the first 32,768 bytes of AGENTS.md, and in real files the five rules every turn needs stood far behind it, so Codex sessions never saw them; a file made fresh at the first conversation held none of them; on 27 December 2026 every progress check of a project confirmed on another machine recorded that it could not check, and the project stood still for two and a half hours — surface: creating an agent with the installer or the Mac app and one message in the conversation of the owner and the instruction file of Codex sessions and the progress check, the wake-up of a project that stands still, and the pause between two restarts

1. **Harm, one per member:** (1) On a computer with several user accounts a new agent could get a port that an agent of another account already used. It could not start there, but the other agent answered, and setup took that answer for its own. The person had a finished setup and no agent. (2) An agent used to send reports about faults of Instar to the people who maintain it, without asking its owner. That has ended, but no owner is told, neither that it happened nor that it has stopped. (3) Codex reads the first 32,768 bytes of AGENTS.md and drops the rest without a word. In real files the five rules every turn needs stood far behind that limit, and a file made at the first conversation did not hold them at all. (4) A project can be confirmed on one machine and worked on by another. The working machine looked for the confirmation only in its own records, so every check said that it could not check and a project that stood still was not woken.
2. **Smallest change:** (1) The port is tried before it is given out and held until the new agent is entered in the list, and setup compares the answer with the start that the new agent itself has written down. LIVE: on with the installation. (2) One sentence, told once, behind an ordinary answer, to an owner whose own agent did send such reports. It asks nothing and offers nothing. LIVE: on with the installation. (3) One function puts eight whole sections directly behind the banner when they do not all end before the limit. The updater calls it after its last addition; setup and the first conversation call it right after they write a new file. LIVE: on with the installation. (4) The check, and the step that sends the wake-up, look up the confirmation in the records of all machines, with the reading that the project page already uses. LIVE: on with the installation.
3. **Left out:** (1) The range of ports, the port an existing agent has, the start of the server, its public answer and every sign-in. (2) Whether a report may be sent is decided where it was before; this part cannot send one and cannot record a yes. (3) The length of the file, the wording of every section and the order of all others. (4) Attempts, checks and progress still come only from the records of the machine that owns the conversation, and only that machine judges and wakes.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A new agent gets its own free port | group-a-new-agent-gets-its-own-port-and-says-what-is-true.md | upgrades/side-effects/a-new-agent-gets-its-own-port-and-says-what-is-true.eli16.md |
| The owner is told once that reports have stopped | group-a-new-agent-gets-its-own-port-and-says-what-is-true.md | upgrades/side-effects/a-new-agent-gets-its-own-port-and-says-what-is-true.eli16.md |
| Codex reads the needed rules first | group-a-new-agent-gets-its-own-port-and-says-what-is-true.md | upgrades/side-effects/a-new-agent-gets-its-own-port-and-says-what-is-true.eli16.md |
| The progress check finds a project that was confirmed on another machine | group-a-new-agent-gets-its-own-port-and-says-what-is-true.md | upgrades/side-effects/a-new-agent-gets-its-own-port-and-says-what-is-true.eli16.md |

S1808 and S1798 both change src/commands/init.ts: S1808 takes the search for a free port from the registry module, S1798 completes a new instruction file. The places are apart, and the joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one gives a new agent a port that is really free and checks that this agent answers, one tells an owner once that fault reports are no longer sent, one puts the rules of every turn where Codex reads them, and one lets the progress check find a project confirmed on another machine, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the free port a revert does. For the sentence a revert does. For the order of the rules a revert does. For the progress check a revert does.

## Side-effects questions

1. **Over-block:** A port whose holder does not answer in time counts as taken, and the next one is tried. If the records of one machine cannot be read, a project confirmed here is also recorded as not checkable.
2. **Under-block:** An owner who was asked before, whatever the answer was, is not told. When it is not known whether the message arrived, it is not repeated. A rule outside these eight sections can still stand behind the limit.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No authority changes: setup only looks more closely before it says that an agent has started. The message goes out under a named producer of the program, which a request from outside cannot use. No authority changes: the same rules stand in another order. Who owns a conversation and who may wake a project stay as they are. See docs/signal-vs-authority.md.
5. **Interactions:** S1808 and S1798 share src/commands/init.ts, in places that do not touch. Two setups at the same time each get their own port; a held port is given back after five minutes or when a setup is broken off. The answer to the owner goes out first and does not wait for the sentence. It waits until no running machine of the agent has a version from before the stop. Nothing a person wrote into the file is changed or removed, and a second run changes nothing. An owner decision to let a project go on is now also seen when it was recorded on another machine, as the pause already was.
6. **External surfaces:** Setup of a new agent: when the agent does not answer after the change to automatic start, setup says so and names the place of the details; One message of two short sentences in the conversation of the owner, once; The file AGENTS.md of an agent on Codex: the same lines, eight sections further in front; What the progress check records for a project, and when a project that stands still is woken.
7. **Multi-machine posture:** A port is a matter of one computer; nothing is copied. The mark that it was told lies on one machine, so an agent on several machines, each of which had sent reports, may tell it once on each. Each machine updates its own file. The confirmation counts whichever machine wrote it, and the newest one counts.
8. **Rollback cost:** revert the commit, or one member's files. A port is given out again without a real try; a held port in the list is ignored by the version before. The sentence is no longer told; the mark stays as a small file without effect, and reports stay held back. Files keep the better order until something writes them again; nothing depends on it. No stored data changes.

## Framework generality

The port belongs to the server of the agent, whatever framework its sessions use. The server sends the sentence, whatever framework a session uses. Only the instruction file of Codex changes; the file of Claude Code stays as it is. The progress check works on records of the server and is the same for every framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The free port, joined with main, on the Mac mini on 27 December 2026: on the code before the change 98 of 106 cases of the five test files pass and exactly eight fail, on what they check. With it all 5531 cases of the 305 named files pass; 11 more are switched off in main itself.
- The sentence, joined with main, on 27 December 2026: on the code before the change 17 of 27 cases of the three test files pass and exactly ten fail, on what they check (on a Linux machine). With it all 3713 cases of the 243 named files pass, none skipped (on the Mac mini).
- The order of the rules, joined with main, on 27 December 2026: on the code before the change 4 of 10 cases of the two test files pass and exactly six fail, on what they check. With it all 17603 cases of the 138 named files pass, taken over three runs; one new case had a mistake in its own filler text, which was corrected between them.
- The progress check, joined with main, on 27 December 2026: without the repair 72 of 78 cases of the three test files pass and exactly six fail, on what they check. With it all 2336 cases of the 148 named files pass; 10 more are switched off in main itself.

## 6b. Operator-surface quality

The free port adds no screen. The sentence is an ordinary message; no screen and no button. The order of the rules has no screen. The progress check has no screen.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Each port of the range is tried once per setup; nothing repeats. It is told once; after a clear refusal it is tried again after an hour at the earliest, behind an ordinary answer. The function runs once per update and once per new file, and changes nothing when the order is right. A check that cannot read every machine writes no progress and sends no wake-up; the limit of wake-ups stays.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The check of a port used the list of running programs, which does not show those of another account; now the port itself is tried. Both ways out already ask for a recorded yes; no owner was told that sending had stopped. The updater added its sections at the end; nobody looked at how far Codex reads. The project page already read all machines; the progress check did not.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the free port; one run for the sentence; one run for the order of the rules; one run for the progress check), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, three points, all answered in the record of the change, One completed run on 26 December 2026, four points, all answered in the record of the change, One completed run on 27 December 2026, three points: one corrected in the text, one answered, one stated as a limit, One completed run on 27 December 2026, four points, all answered in its own record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A new agent gets a port that is really free, and setup checks that the right agent answers

- **Harm:** a computer can have several user accounts, each with its own agent. When a new agent was set up, the installer looked for a free port in a list of running programs. That list does not show the programs of another account. So the new agent could get a port that was taken. It could not start there, but the agent of the other account answered, and the installer took that answer for its own: “started”. The person had a finished setup and no agent.
- **Smallest change:** try the port before it is given out, hold it until the new agent is entered in the list, and compare the answer with the start that the new agent itself has written down.
- **Left out on purpose:** the range of ports, the port an existing agent has, the start of the server, its public answer and its stored start record, and every sign-in.

### Summary of the change

firstAvailable tries the ports in one child process: a refused connection, the old look-up, then a real bind on 127.0.0.1. reserve holds the port under the lock of the list, registerAgent replaces the hold. installedServerHealthy compares the public answer with state/boot-readiness.json of the new agent, and at the handover to the service it leaves out the start before.

### Decision-point inventory

Two, both in code. One: whether a port may be given out. It needs a refused connection, no known listener and a successful bind. Two: whether the new agent has started. The time it was ready, the length of the start and the moment it began must agree with its own record.

### 1. Over-block

A port that a program holds without answering is passed over.

### 2. Under-block

Two accounts that set up an agent in the same second can still pick the same port. The one that comes second then does not start, and setup now says so.

### 3. Level-of-abstraction fit

Simplest sound route: the list of agents, where every way to a port comes together, and the installer, which makes the promise that the agent runs.

### Framework generality

the same on all frameworks. The port is chosen before a framework runs.

### 4. Signal and authority

None is added. The check against the stored start comes before any sign-in data is sent. It tells starts apart and is no proof of ownership. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. Every step is decided by code.

### 5. Interactions

An agent of an older version keeps its start record in the same form, so a repeated setup accepts it. An older version in the same account can write the list without the held ports; the real try still protects against a running agent.

### 6. External surfaces

The choice of the port and two answers of setup. The list of agents can hold a new field for held ports, which older versions ignore. No route and no setting.

### 7. Multi-machine posture

A port belongs to one computer. Nothing is shared between machines.

### 8. Rollback cost

Revert the commit and install. A held port in the list is ignored by the version before.

### Conclusion

A finished setup now means that this agent runs. Nothing was measured for this record.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A held port ends with the entry of the agent or after five minutes.

### Evidence pointers

tests/unit/agent-registry.test.ts, tests/unit/install-flow.test.ts, tests/integration/installer-listener.test.ts, tests/e2e/agent-registry-isolated-process.test.ts, tests/e2e/listen-early-boot-lifecycle.test.ts. Nothing was measured for this record.

### Seen before

- **Searched:** every place that gives out a port (installer, setup, init, the list of agents), the start record of the server and the checks after a start.
- **Found:** three copies of the same search in the list of programs, and a start record that already holds the time and length of the last start.
- **Differs:** the search is now one function with a real try. The start record is read as it is; nothing is added to it.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. None changed the code.

- **Is a hold of five minutes right for a slow installation?** The hold only bridges the time until the new agent is entered in the list, and that is an early step of setup. If it runs out before that, nothing is lost: the next setup tries the port for real, and an agent that is already running there is seen. A hold that somebody has to renew would need a second running program and would stay behind when setup is broken off. The number is a choice and is named as one.
- **Do the time and the length of a start prove who answers?** They tell one start from another: another agent, an older start, and the start before the handover are all told apart. They are not a secret and not a proof of ownership. The record claims no more than that, and a stronger proof would be a change of its own.
- **Was the original failure shown?** Yes, with real listeners. A case opens a port that the list of programs does not show, and the state before gives out exactly this port. Another case starts a real server that answers for a stranger, and the state before accepts it. Eight cases fail before the change and pass after it. A walk with two real accounts on one computer follows after the installation.

### Second-pass review

**Reviewer:** No Security Stalls, and Easy Setup for New People for the way through setup. Neither wrote the change.

**Verdict:** PASS on the code from both, on 27 December 2026, on the third version.

1. A port counts as free only after a refused connection, the look-up as before and a real bind. The first version trusted the bind alone, which a listener on all addresses can escape.
2. Second correction: a look-up that fails or takes too long no longer blocks a port. The refused connection and the bind still decide.
3. An agent of an older version is accepted with its start record in the old form. Nothing is added to that record.
4. “Your agent could not be reached after restarting” comes only when neither the service nor its replacement has answered within a minute. Before, setup said that the agent was running without looking.
5. The lock is taken before the list exists, so two first setups wait for each other.
6. A listener on another network address still needs a working look-up. The case for it runs where a second address and the program lsof are there.
7. After these passes one check of the project asked that the port check be counted among the blocking calls, because the running server uses it too. No Security Stalls read those lines and passed them; the choice of the port is unchanged.

Nothing on a page changes, so there are no pictures.

Tier 1. Runtime file: src/core/AgentRegistry.ts, src/commands/install.ts, src/commands/init.ts, src/commands/setup.ts. Test file: tests/unit/agent-registry.test.ts, tests/unit/install-flow.test.ts, tests/integration/installer-listener.test.ts, tests/e2e/agent-registry-isolated-process.test.ts, tests/e2e/listen-early-boot-lifecycle.test.ts.

- **Harm removed.** A computer can have several user accounts, each with its own agent. When a new agent was set up, the installer looked for a free port in a list of running programs. That list does not show the programs of another account. So the new agent could get a port that was taken. It could not start there, but the agent of the other account answered, and the installer took that answer for its own: “started”. The person had a finished setup and no agent.
- **Smallest change.** Try the port before it is given out, hold it until the new agent is entered in the list, and compare the answer with the start that the new agent itself has written down.
- **Left out on purpose.** The range of ports, the port an existing agent has, the start of the server, its public answer and its stored start record, and every sign-in.
- **Over-block and under-block.** A port whose holder does not answer in time counts as taken, and the next one is tried.
- **Failure.** If no port in the range is free, setup stops with the same message as before. If the start record of the agent is missing or cannot be read, setup does not say that the agent has started.
- **Does the server wait?** Usually less than a second longer. Each port that is not free costs a short try.
- **Layer and authority.** None is added. The check against the stored start comes before any sign-in data is sent. It tells starts apart and is no proof of ownership. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A port belongs to one computer. Nothing is shared between machines.
- **External surfaces.** The choice of the port and two answers of setup. The list of agents can hold a new field for held ports, which older versions ignore. No route and no setting.
- **Rollback.** Revert the commit and install. A held port in the list is ignored by the version before.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that gives out a port (installer, setup, init, the list of agents), the start record of the server and the checks after a start.
- **Found:** three copies of the same search in the list of programs, and a start record that already holds the time and length of the last start.
- **Differs:** the search is now one function with a real try. The start record is read as it is; nothing is added to it.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. None changed the code.

- **Is a hold of five minutes right for a slow installation?** The hold only bridges the time until the new agent is entered in the list, and that is an early step of setup. If it runs out before that, nothing is lost: the next setup tries the port for real, and an agent that is already running there is seen. A hold that somebody has to renew would need a second running program and would stay behind when setup is broken off. The number is a choice and is named as one.
- **Do the time and the length of a start prove who answers?** They tell one start from another: another agent, an older start, and the start before the handover are all told apart. They are not a secret and not a proof of ownership. The record claims no more than that, and a stronger proof would be a change of its own.
- **Was the original failure shown?** Yes, with real listeners. A case opens a port that the list of programs does not show, and the state before gives out exactly this port. Another case starts a real server that answers for a stranger, and the state before accepts it. Eight cases fail before the change and pass after it. A walk with two real accounts on one computer follows after the installation.

### Framework generality

the same on all frameworks. The port is chosen before a framework runs.

## Member: The owner is told once that fault reports are no longer sent

- **Harm:** An agent used to send reports about faults of Instar to the people who maintain it, without asking its owner. That has ended: without a recorded yes nothing is sent. But no owner is told, neither that it happened nor that it has stopped.
- **Smallest change:** One sentence, told once, to an owner whose own agent did send such reports. It asks nothing and offers nothing.
- **Left out on purpose:** Whether a report may be sent is decided where it was before; this change cannot send one and cannot record a yes. An owner who was asked before, whatever the answer was, is not told.

### Summary of the change

The owner learns once that reports were sent and no longer are.

### Decision-point inventory

It is told as something that belongs to the owner, so it is delivered and not only kept in the quiet list. It is marked before it is sent. It asks nothing, because nothing has to be decided.

### 1. Over-block

None. Nothing is refused or held back by this change.

### 2. Under-block

An owner without a conversation with the agent cannot be told. An agent whose list no longer holds a sent report does not tell it.

### 3. Level-of-abstraction fit

Simplest sound route: The part knows nothing of messengers or reports; the route file hands it both. The rule for sending stays in one place and is only asked.

### Framework generality

The message is sent by the server, so it is the same for every framework.

### 4. Signal and authority

No authority changes. The message is sent under a named producer of the program, which a request from outside cannot use. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands behind the same answers as the note about a first result and does not touch it. The mark is its own file and is not an answer, so a later question about reports is not taken as already asked.

### 6. External surfaces

One message of two short sentences in the owner's own conversation, even if the answer before it was given in another conversation. No new screen and no button.

### 7. Multi-machine posture

The mark that it was told lies on one machine. An agent that runs on several machines, each of which had sent reports, may tell it once on each. It waits until no running machine has a version from before the stop.

### 8. Rollback cost

Reverting ends the message. The mark stays as a small file without effect. Reports stay held back either way.

### Conclusion

One sentence, once, only where it is true. To be looked at after the installation: our own test agent with an invented sent report must say the sentence once behind its next answer, and not again after a restart.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing stays open. The agents' guides tell what to answer if the owner asks further.

### Evidence pointers

tests/unit/reports-stopped-notice.test.ts, tests/integration/first-result-wiring.test.ts, tests/e2e/reports-stopped-notice-alive.test.ts. To be looked at after the installation: our own test agent with an invented sent report must say the sentence once behind its next answer, and not again after a restart.

### Seen before

- **Searched:** every place that sends a report, everything an owner reads about reports, and the ways an agent may write to its owner without being asked.
- **Found:** both ways out, the first try and every retry, already ask for the recorded yes. No message to the owner says that sending has stopped.
- **Changed:** one small part that tells it, and its place behind an ordinary answer.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Can two machines each tell it?** Yes, when both had sent reports. Sharing the mark would need a new kind of record between machines for one sentence that is said once. A second telling of a true sentence does no harm; the limit is named in this record.
- **Can a crash after the mark swallow the message?** Yes, in the short moment between the mark and the messenger's answer. The other order could repeat the message at every restart. An unclear outcome is noted as a fault, and the agents' guides hold the same answer for an owner who asks.
- **Is an owner who was asked before really informed?** Not always about the time before the question. But "without asking you" would be false for a report that went out with a yes, and the record does not say which report went out when. A false sentence is worse than a missing one.
- **Is an unasked message without a task justified?** Once, yes: it is about something that was done with the owner's agent without the owner's knowledge. It comes behind an ordinary answer, is never repeated, and an owner whose agent sent nothing hears nothing.

### Second-pass review

**Reviewer:** Ladder Operations for the code; One Decision Card for the words. Neither wrote the code.

**Verdict:** CODE PASS on 27 December 2026 on head 9e27f3ceea2b342e953f17389db8d95194b06cd5

Both read the whole difference on 26 December 2026. On 27 December the change was moved to a newer base; Ladder Operations compared both versions, and the added and removed lines are the same.

After that a run found one line missing. The case "every emitter that sends into a loud category is in the reviewed baseline, and nothing else" (tests/unit/notification-silent-by-default-ratchet.test.ts) failed, because this notice reaches the owner by default and was not yet in the reviewed list. It now stands in docs/notification-default-posture-baseline.json with its reason. Ladder Operations read these two lines on 27 December and found nothing else changed. The proof is in the runs named in this record.

Last, one import line was moved four lines down, so that the change joins with a newer version of the same file. Ladder Operations read that difference; no character of the line changed.

Tier 1. Runtime file: src/core/reportsStoppedNotice.ts, src/server/routes.ts, src/messaging/notificationStampers.ts, src/messaging/NotificationSelectivityGate.ts, docs/notification-default-posture-baseline.json. Test file: tests/unit/reports-stopped-notice.test.ts, tests/integration/first-result-wiring.test.ts, tests/e2e/reports-stopped-notice-alive.test.ts.

- **Harm removed.** An agent used to send reports about faults of Instar to the people who maintain it, without asking its owner. That has ended: without a recorded yes nothing is sent. But no owner is told, neither that it happened nor that it has stopped.
- **Smallest change.** One sentence, told once, to an owner whose own agent did send such reports. It asks nothing and offers nothing.
- **Left out on purpose.** Whether a report may be sent is decided where it was before; this change cannot send one and cannot record a yes. An owner who was asked before, whatever the answer was, is not told.
- **Over-block and under-block.** An owner who was asked before is not told, even when reports had gone out earlier still.
- **Failure.** When it is not known whether the message arrived, it is not repeated, and the fault is noted. An owner can then miss it. A second telling was judged worse than none, because the agents' guides carry the answer as well.
- **Does the server wait?** No. The answer to the owner goes out first and does not wait for it.
- **Layer and authority.** No authority changes. The message is sent under a named producer of the program, which a request from outside cannot use. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The mark that it was told lies on one machine. An agent that runs on several machines, each of which had sent reports, may tell it once on each. It waits until no running machine has a version from before the stop.
- **External surfaces.** One message of two short sentences in the owner's own conversation, even if the answer before it was given in another conversation. No new screen and no button.
- **Rollback.** Reverting ends the message. The mark stays as a small file without effect. Reports stay held back either way.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that sends a report, everything an owner reads about reports, and the ways an agent may write to its owner without being asked.
- **Found:** both ways out, the first try and every retry, already ask for the recorded yes. No message to the owner says that sending has stopped.
- **Changed:** one small part that tells it, and its place behind an ordinary answer.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Can two machines each tell it?** Yes, when both had sent reports. Sharing the mark would need a new kind of record between machines for one sentence that is said once. A second telling of a true sentence does no harm; the limit is named in this record.
- **Can a crash after the mark swallow the message?** Yes, in the short moment between the mark and the messenger's answer. The other order could repeat the message at every restart. An unclear outcome is noted as a fault, and the agents' guides hold the same answer for an owner who asks.
- **Is an owner who was asked before really informed?** Not always about the time before the question. But "without asking you" would be false for a report that went out with a yes, and the record does not say which report went out when. A false sentence is worse than a missing one.
- **Is an unasked message without a task justified?** Once, yes: it is about something that was done with the owner's agent without the owner's knowledge. It comes behind an ordinary answer, is never repeated, and an owner whose agent sent nothing hears nothing.

### Framework generality

The message is sent by the server, so it is the same for every framework.

## Member: Codex reads the needed rules first

- **Harm:** Codex reads the first 32,768 bytes of AGENTS.md and drops the rest without a word. The updater adds its sections at the end, so in real files the five rules every turn needs stood far behind that limit. A file made at the first Codex conversation holds identity and the relay rules only.
- **Smallest change:** one function that puts eight whole sections directly behind the banner when they do not all end before the limit. The updater calls it after its last addition; setup and the first conversation call it right after they write a new file.
- **Left out on purpose:** the length of the file, the wording of every section and the order of all others. What stands behind the limit is still not read by Codex. No session is told about it.

### Summary of the change

codexFirstRules.ts holds the list of headings, the limit and the one function. PostUpdateMigrator calls it as its last step on AGENTS.md and offers it for a new file. Tier 1, the lightest of the review levels: text order only, undone by a revert.

### Decision-point inventory

One: is a section whole before the limit? It is counted in bytes, not judged.

### 1. Over-block

Nothing is refused, so nothing can be refused wrongly.

### 2. Under-block

Only eight named sections are looked at. The call at the first conversation has no test of its own; if it were lost, the next update would still add the rules. If a later section is needed in every turn, its heading has to be added to the list.

### 3. Level-of-abstraction fit

Simplest sound route: the order is made where the file is written: by the updater after its last addition, and at the two places that write a new file. The renderer alone cannot do it, because the text of one rule is built by the updater.

### Framework generality

Only AGENTS.md is ordered: Codex cuts that file at 32,768 bytes. CLAUDE.md and GEMINI.md keep their order. Other engines that share AGENTS.md read the same rules, now earlier.

### 4. Signal and authority

No decision changes and nothing gets a new right. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgement. Headings are compared exactly and bytes are counted; no model is called.

### 5. Interactions

The updater finds sections by their headings, so its later corrections work at the new place too. The block of feature notes stays where it is. The renderer can still write the file anew; the rules are then added at once.

### 6. External surfaces

The order of sections in one instruction file. No route, page, message or stored data changes.

### 7. Multi-machine posture

Each machine orders its own file at its own update, or when it writes a new one. Nothing is shared. A running Codex conversation has read the file already; the new order counts from the next conversation on.

### 8. Rollback cost

Revert the commit. Files keep the better order until something writes them again; nothing depends on it.

### Conclusion

The eight sections stand whole before the limit after every update and in every new file, as long as they are together shorter than the limit; today they fill less than half of it. How much a Codex session then follows them is a different question and is not claimed here. On a copy of a real file, many times longer than the limit, the eight sections now end in the first half of the part Codex reads; before, the five rules stood far behind it. A new file has them whole before the limit too. No line was lost, and a second run changed nothing. Completing a new file took about 0.1 seconds.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/codex-first-rules.test.ts, tests/e2e/claude-md-reference-layout-init-lifecycle.test.ts. On a copy of a real file, many times longer than the limit, the eight sections now end in the first half of the part Codex reads; before, the five rules stood far behind it. A new file has them whole before the limit too. No line was lost, and a second run changed nothing. Completing a new file took about 0.1 seconds.

### Seen before

- **Searched:** the renderer, the updater steps that write AGENTS.md, open pull requests and landed changes.
- **Found:** the updater step that copies sections from the full instructions, and the renderer that writes identity and relay rules.
- **Differs:** both only add. Neither knew the limit, and one of the five texts exists only in the updater, so a change of the renderer alone would not reach it.

### Constitution check

One completed run on 27 December 2026, 113 standards, three possible points. One changed the text, one is answered, one is a limit that this record states.

- **All eight sections fit, always.** Right, and corrected: the record now says that this holds as long as they are together shorter than the limit. Today they fill less than half of it. The function counts bytes and never cuts a section itself.
- **Instructions behind the limit stay unread, and no session is told.** True, and stated as a limit. It was so before this change. The change moves the rules needed in every turn out of that part; it does not claim that the rest is read.
- **A ninth rule has to be added to the list by hand.** Answered: which rule is needed in every turn is a choice somebody has to make; it cannot be read off a heading. The list is one place in one file, and the record names it.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole difference on 27 December 2026 and compared the present version with the one it had read, the same day.

**Verdict:** PASS on the code

It also ran the program on copies: a new file with and without Telegram, a file with all eight sections behind everything else, a whole update twice, and a rule placed directly before the generated feature notes. No line was lost, and the second update changed nothing.

Points taken over: the setup case for an agent on Codex alone now expects the five headings before any update, and the comment says exactly where a section ends.

After the first full test run the reviewer read one more changed line, in a test, and passed it again: the case for a file that is already in order now has a heading before its filler text. No source line changed.

Known and left: a file with a very long text without any heading directly behind the last of these rules gets its rules placed above its title. No line is lost, and a second update changes nothing.

Tier 1. Runtime file: src/core/codexFirstRules.ts, src/core/PostUpdateMigrator.ts, src/commands/server.ts, src/commands/init.ts, src/scaffold/agentSpeedDeadlines.ts. Test file: tests/unit/codex-first-rules.test.ts, tests/e2e/claude-md-reference-layout-init-lifecycle.test.ts.

- **Harm removed.** Codex reads the first 32,768 bytes of AGENTS.md and drops the rest without a word. The updater adds its sections at the end, so in real files the five rules every turn needs stood far behind that limit. A file made at the first Codex conversation holds identity and the relay rules only.
- **Smallest change.** One function that puts eight whole sections directly behind the banner when they do not all end before the limit. The updater calls it after its last addition; setup and the first conversation call it right after they write a new file.
- **Left out on purpose.** The length of the file, the wording of every section and the order of all others. What stands behind the limit is still not read by Codex. No session is told about it.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a rule outside these eight sections can still stand behind the limit.
- **Failure.** If the text cannot be built or written at setup, setup says so and goes on; at the first conversation the server log says so and the session starts as before. The next update tries again. A heading that stands in the file twice stays where it is.
- **Does the server wait?** At the first Codex conversation of an agent, once, about a tenth of a second while the new file is completed. Otherwise no.
- **Layer and authority.** No decision changes and nothing gets a new right. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine orders its own file at its own update, or when it writes a new one. Nothing is shared. A running Codex conversation has read the file already; the new order counts from the next conversation on.
- **External surfaces.** The order of sections in one instruction file. No route, page, message or stored data changes.
- **Rollback.** Revert the commit. Files keep the better order until something writes them again; nothing depends on it.
- LIVE: on with the installation, no practice period

### Seen before

- **Searched:** the renderer, the updater steps that write AGENTS.md, open pull requests and landed changes.
- **Found:** the updater step that copies sections from the full instructions, and the renderer that writes identity and relay rules.
- **Differs:** both only add. Neither knew the limit, and one of the five texts exists only in the updater, so a change of the renderer alone would not reach it.

### Constitution check

One completed run on 27 December 2026, 113 standards, three possible points. One changed the text, one is answered, one is a limit that this record states.

- **All eight sections fit, always.** Right, and corrected: the record now says that this holds as long as they are together shorter than the limit. Today they fill less than half of it. The function counts bytes and never cuts a section itself.
- **Instructions behind the limit stay unread, and no session is told.** True, and stated as a limit. It was so before this change. The change moves the rules needed in every turn out of that part; it does not claim that the rest is read.
- **A ninth rule has to be added to the list by hand.** Answered: which rule is needed in every turn is a choice somebody has to make; it cannot be read off a heading. The list is one place in one file, and the record names it.

### Framework generality

Only AGENTS.md is ordered: Codex cuts that file at 32,768 bytes. CLAUDE.md and GEMINI.md keep their order. Other engines that share AGENTS.md read the same rules, now earlier.

## Member: The progress check finds a project confirmed on another machine

- **Harm:** when an agent runs on several machines, a project can be confirmed on one and worked on by another. The machine that does the work looked for the confirmation only in its own records. It was not there, so every progress check said that it could not check. A project that stood still was not woken. On 27 December 2026 a project stood still for two and a half hours because of this.
- **Smallest change:** the check, and the step that sends the wake-up, now look up the confirmation in the records of all machines, with the reading that the project page already uses.
- **Left out on purpose:** attempts, checks and progress still come only from the records of the machine that owns the conversation, and only that machine judges and wakes. No setting, no stored record and no page is changed.

### Summary of the change

ChiefOfStaffLoop gets one private function, completeBinding, that folds the binding from the complete union of all machines and throws when it is not complete. bindingSummary (the project page), linkedProgressAttempt, recordLinkedProgress and actionGate use the binding from there. ChiefOfStaffActionProtocol takes the binding that it writes into the executing record, and without which it refuses a guarded wake, from the same complete union. Attempts, check records and progress are still folded from loadMomentumEvidence, the own journal.

### Decision-point inventory

One, by fixed rules: which binding counts, the newest over all machines, or none when not everything can be read. No model is asked.

### 1. Over-block

If the records of one other machine cannot be read completely, no project of this machine is judged or woken by this check until they can be read. Before, one with its confirmation here was. The pause between two restarts already refused in that case, so no restart is lost. A machine that is only switched off does not count as unreadable: its records received so far are read.

### 2. Under-block

None known. A newer confirmation that has not arrived yet from another machine cannot be seen; the next check sees it.

### 3. Level-of-abstraction fit

Simplest sound route: the class that already holds the reading for the project page, and the one step that sends a wake-up. A second reading in the check would have to be kept equal by hand.

### Framework generality

No framework difference. The confirmation and the check are records of the server; whether the session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. Who owns a conversation, who may wake a project and how often stay as they are. An owner decision to let a project go on is now also seen when it was recorded on another machine, as the pause already was. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The turn-end capture asks for the scope at its start and its end and compares both, as before. The wake-up compares the scope again right before it is sent. The pause between two restarts already read the records of all machines for the pause of the owner; it now takes the whole binding from the same reading.

### 6. External surfaces

What the progress check records for a project, and when a project that stands still is woken. No page changes.

### 7. Multi-machine posture

This is the point of the change: the confirmation counts whichever machine wrote it, and the newest one counts, as on the project page. If the records of one machine cannot be read completely, the answer is that it could not check, never a guess.

### 8. Rollback cost

Revert the commit. No stored data changes.

### Conclusion

With invented records of two machines the check finds the project, judges it and allows the next restart after the one-hour floor; with one machine unreadable it says that it could not check. One more complete reading of the project records for each check and each wake-up of an enrolled project. The pause between two restarts already made the same reading.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is sent more often than before: the pause between two wake-ups, the weekly limits and the stop after several attempts without progress hold as they were. The next check of the project gives a judgment, and the project record shows it.

### Evidence pointers

tests/unit/chief-of-staff-momentum-s12.test.ts, tests/unit/ChiefOfStaffActionProtocol.test.ts, tests/integration/project-momentum-s10-capture.test.ts. One more complete reading of the project records for each check and each wake-up of an enrolled project. The pause between two restarts already made the same reading.

### Seen before

- **Searched:** every place that reads the confirmation of a project, the reading of the project page, the design text of the wait states, and the open changes at the same file.
- **Found:** the complete reading over all machines exists and the project page uses it; the progress check did not.
- **Not a repeat:** main still reads only the own records; six cases fail without this change.
- **Honest limit:** shown with invented records, and on a copy in memory of the records of the project that stood still: with only the own records no scope was found, with the joined records it was. A reader found the fourth place, the sending of the wake-up, before any test ran. To be looked at after the installation: the next check of the project that stood still, and its next wake-up.

### Constitution check

One completed run on 27 December 2026 at 14:26 Pacific, 113 standards, four possible points:

- **The pause of one hour between two restarts (Judgment Within Floors):** this change does not set it. It existed for every project whose confirmation stands on its own machine; a project confirmed on another one wrongly waited a whole day. It is a limit on how often an agent may act on its own, and the owner can start a project again at any time.
- **One unreadable machine stops the check for every project (Structure Decides Alone Only on an Exact Match):** on purpose. The records that cannot be read may hold a newer version of just this project, one that is closed or paused by its owner. Which project they concern can only be known by reading them. The project page and the pause between two restarts answer the same way, and the server reports that the reading was incomplete.
- **Records received so far from a machine that is switched off (Verify the State, Not Its Symbol):** correct, and the record says so above. A newer version that has not arrived cannot be seen by any machine. Waiting for every machine to be on would stop all projects whenever a laptop is closed. The next check after the records arrive uses the newer version.
- **The look at the running project (No Deferrals):** it cannot be done before the installation. It is recorded with the session that found the fault, which reads the first check and the first wake-up of that project afterwards. The behaviour itself is tested here on the real check and the real sending.

### Second-pass review

**Reviewer:** No Security Stalls and Project Momentum, two sessions that wrote neither the change nor this record, read the code on 27 December 2026.

**Verdict:** PASS

1. First round, returned: the check found the project, but the step that sends the wake-up still read the confirmation only from the records of its own machine. No wake-up would have gone out, and a restart would not have been credited to the project. Repaired: that step takes the confirmation from the joined reading too.
2. Second round: both new cases for the sending run through the real protocol and fail on the old code for the right reason. If not everything can be read, there is no confirmation and the wake-up is refused, as before. The record itself stays local.
3. Every remaining reading of only the own records is one of attempts, checks or progress.
4. The decision of an owner to let a project go on is now seen from another machine too. That is right: it is the owner's own word, and the pause was already read that way.
5. The newest confirmation counts, as on the project page: every edit of a project on another machine makes a second version, and refusing both would bring the fault back after each edit.
6. Noted, no condition: each check reads the own records twice in full, once alone and once joined. If that is ever noticed, one reading can serve both.

Tier 1. Runtime file: src/core/ChiefOfStaffLoop.ts, src/core/ChiefOfStaffActionProtocol.ts. Test file: tests/unit/chief-of-staff-momentum-s12.test.ts, tests/unit/ChiefOfStaffActionProtocol.test.ts, tests/integration/project-momentum-s10-capture.test.ts.

- **Harm removed.** When an agent runs on several machines, a project can be confirmed on one and worked on by another. The machine that does the work looked for the confirmation only in its own records. It was not there, so every progress check said that it could not check. A project that stood still was not woken. On 27 December 2026 a project stood still for two and a half hours because of this.
- **Smallest change.** The check, and the step that sends the wake-up, now look up the confirmation in the records of all machines, with the reading that the project page already uses.
- **Left out on purpose.** Attempts, checks and progress still come only from the records of the machine that owns the conversation, and only that machine judges and wakes. No setting, no stored record and no page is changed.
- **Over-block and under-block.** Over-block: if the records of one machine cannot be read, a project whose confirmation stands here is now also recorded as not checkable. Under-block: none known.
- **Failure.** If the records cannot be read completely, the answer is that it could not check, no progress is written and no wake-up is sent, as before.
- **Does the server wait?** No.
- **Layer and authority.** None is added. Who owns a conversation, who may wake a project and how often stay as they are. An owner decision to let a project go on is now also seen when it was recorded on another machine, as the pause already was. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is the point of the change: the confirmation counts whichever machine wrote it, and the newest one counts, as on the project page. If the records of one machine cannot be read completely, the answer is that it could not check, never a guess.
- **External surfaces.** What the progress check records for a project, and when a project that stands still is woken. No page changes.
- **Rollback.** Revert the commit. No stored data changes.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that reads the confirmation of a project, the reading of the project page, the design text of the wait states, and the open changes at the same file.
- **Found:** the complete reading over all machines exists and the project page uses it; the progress check did not.
- **Not a repeat:** main still reads only the own records; six cases fail without this change.
- **Honest limit:** shown with invented records, and on a copy in memory of the records of the project that stood still: with only the own records no scope was found, with the joined records it was. A reader found the fourth place, the sending of the wake-up, before any test ran. To be looked at after the installation: the next check of the project that stood still, and its next wake-up.

### Constitution check

One completed run on 27 December 2026 at 14:26 Pacific, 113 standards, four possible points:

- **The pause of one hour between two restarts (Judgment Within Floors):** this change does not set it. It existed for every project whose confirmation stands on its own machine; a project confirmed on another one wrongly waited a whole day. It is a limit on how often an agent may act on its own, and the owner can start a project again at any time.
- **One unreadable machine stops the check for every project (Structure Decides Alone Only on an Exact Match):** on purpose. The records that cannot be read may hold a newer version of just this project, one that is closed or paused by its owner. Which project they concern can only be known by reading them. The project page and the pause between two restarts answer the same way, and the server reports that the reading was incomplete.
- **Records received so far from a machine that is switched off (Verify the State, Not Its Symbol):** correct, and the record says so above. A newer version that has not arrived cannot be seen by any machine. Waiting for every machine to be on would stop all projects whenever a laptop is closed. The next check after the records arrive uses the newer version.
- **The look at the running project (No Deferrals):** it cannot be done before the installation. It is recorded with the session that found the fault, which reads the first check and the first wake-up of that project afterwards. The behaviour itself is tested here on the real check and the real sending.

### Framework generality

No framework difference. The confirmation and the check are records of the server; whether the session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.
