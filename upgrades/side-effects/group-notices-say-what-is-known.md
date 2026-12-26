# Side-Effects Review — Group: notices and reports say what is known, and what they leave out

**Version / slug:** `group-notices-say-what-is-known`

**Change class:** correction — corrects: observed: a reading of the program on 26 December 2026 showed that the notice about a connection that could not be restored ends with a question and speaks of several attempts even when none could be delivered; on 26 December 2026 the full text an agent gets after a long conversation was condensed left older messages of the operator out without counting them; on 26 December 2026 the first report of edits left behind named seven work copies with no changed and no new file, beside three real ones; in the message log of one agent 39 notices about a quiet session from 1 November to 26 December 2026 ended with a question such as Want me to check?; on 22 December 2026 four batches of notices about lost connections were put into one sentence that said the sessions had gone quiet and a nudge had not helped — surface: the last notice about a session that lost its connection and the full text an agent gets after a long conversation was condensed and the report of abandoned edits to its reader, and the count on its status page and the notices about a session whose screen stands still and the notice that joins several background sessions, and the one about a failed restart

1. **Harm, one per member:** (1) When a session loses its connection and cannot be reconnected, the notice asked: Want me to dig in? Nobody looks unless the person answers. It also spoke of several attempts, which is not true when the first one could not be delivered at all. Found by an audit of the places where Instar asks a person, 26 December 2026; seen once in the record of the watcher since 22 November. (2) When a long conversation is condensed, the agent gets the newest, the lasting and the decided messages of the operator. All other older ones were left out without a word, and the text could still call itself whole. An agent could conclude that something was never said. Seen on 26 December 2026 in a long conversation. (3) The report of edits that a session left behind named copies in which nothing was left behind, because it asked the question of the clean-up: may this copy be deleted? Seven entries of the first report on 26 December 2026 had no changed and no new file, and a reader can overlook the entry that matters. (4) When the screen of a session stands still, the person got a notice that ended with a question such as Want me to check? Nobody looks unless they answer, so the check was handed to the person. Seen 39 times between 1 November and 26 December 2026. (5) When several background sessions got into trouble at once, the joined notice gave one fixed cause for all of them and dropped a real question when one session had one. Happened with four batches on 22 December 2026. A second text offered to look into a failed restart, though nothing would have done so.
2. **Smallest change:** (1) One text says since when the connection is lost, that it could not be restored, and that the session may not be working. (2) The messages left out by this choice are counted, each once, and the text says the number and how to search them. (3) The report also asks whether there is a changed or a new file. If not, the copy is not named. (4) Three texts end without a question. Two of them say that nothing is needed unless the person is waiting for the session; the third says that the restart did not work. (5) The joined notice lists the text of each watcher unchanged, one line each. The text about a failed restart says what happened and asks nothing.
3. **Left out:** (1) How a lost connection is found, the attempts and their pauses, the record, and the two other notices about the connection. (2) Which messages are chosen, their order, what is shortened for size and its own count, both size limits, and the short text. (3) The clean-up and everything it keeps, how long a copy must rest before it is named, and who gets the report. (4) When and how often a notice about a quiet session is sent, the nudge, the checks before it, the setting for automatic restart and the way it travels. (5) When a session is restarted, which notices are switched on, how long notices are collected and where they go. The question about a restart that is switched off stays word for word.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The question at its end is taken out; how a lost connection is found and repaired stays | group-notices-say-what-is-known.md | upgrades/side-effects/notices-say-what-is-known.eli16.md |
| The choice of messages, their order and both size limits stay; what the choice leaves out is counted | group-notices-say-what-is-known.md | upgrades/side-effects/notices-say-what-is-known.eli16.md |
| A copy with neither a changed nor a new file is no longer named; the clean-up and what it keeps stay | group-notices-say-what-is-known.md | upgrades/side-effects/notices-say-what-is-known.eli16.md |
| Three texts end without a question; when a notice is sent, the nudge and the restart stay | group-notices-say-what-is-known.md | upgrades/side-effects/notices-say-what-is-known.eli16.md |
| A joined notice lists the text of each watcher; when a session is restarted stays | group-notices-say-what-is-known.md | upgrades/side-effects/notices-say-what-is-known.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one text that asked a question nobody needs, or that left out or named something without saying so, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** one: the notice that joins several sessions (S1416) passes on the texts of the notices about a lost connection and a quiet session (S1415, S1405) unchanged, so their new words appear there by themselves.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** The notice does not say whether somebody is looking into it. The line about older messages tells the agent to search first; nothing forces it to. A copy that holds only ignored files is no longer named in the report; the clean-up still keeps it. A person who would have answered yes about a quiet session is no longer asked; they can still ask for a look. A single notice longer than Telegram accepts still goes out whole and is recorded as failed when Telegram refuses it, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** one between the members, named above; they share no file. The two other notices about the connection keep their words. The count for size stays separate: a message that was chosen and then shortened is not counted again. The clean-up asks its own question about a copy as before. The message check judges the notices about a quiet session as ordinary replies; the specification said otherwise and is corrected. Every watcher sends through the place that joins notices, so a changed text of one watcher shows up in the joined notice by itself.
6. **External surfaces:** the last notice about a lost connection, with new words; one line in the full text an agent reads after a long conversation was condensed; a shorter report of abandoned edits and a smaller count on its status page; three notices about a quiet session, with new endings; the text of the joined notice and the text about a failed restart.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The texts are built in the same way whatever engine a session runs on (claude-code, codex-cli, gemini-cli).

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Three of the 21 cases of its test file fail without the change. One of them is new and covers the way on which no attempt could be delivered.
- Six new cases with invented messages; five of them fail without the change.
- One of the 15 cases of its test file fails without the change: a copy with a finished commit and one ignored file. The cases use real git with made-up copies.
- Exactly five cases of two test files fail without the change: the three texts, and the failed restart also when it breaks off.
- Exactly ten of the 64 cases of its four test files fail without the change.

## 6b. Operator-surface quality

No new button. Notices have new words, and one line is added to a text for the agent.

## 6c. Delight the user

A notice about a session in trouble says what is known, and a condensed conversation says how many older messages it leaves out.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The attempts to restore a connection and the restarts keep their number and their pauses.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the notice about a lost connection, 113 standards, two possible points, both answered in the record, one run for the count of messages left out, 113 standards, three possible points: one changed the text, two are answered in the record, one run for the report of abandoned edits, 113 standards, one possible point, answered in the record, one run for the notices about a quiet session, 113 standards, four possible points, all answered in the record, one run for the joined notice, 113 standards, five possible points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The notice about a lost connection says what is known and asks nothing

- **Harm:** when a session loses its connection and cannot be reconnected, the person gets a notice that ends with "Want me to dig in?". Nobody looks unless they answer. It also says "my recovery attempts haven't worked", which is not true when the first nudge could not be delivered at all. Found by an audit of the places where Instar asks a person, 26 December 2026. In the watcher's own record of 229 entries since 22 November this notice stands once.
- **Smallest change:** one text. It says since when the connection is lost, that it could not be restored, and that the session may not be working.
- **Left out on purpose:** how a lost connection is found, the nudges, their number and pauses, the record, the way the notice travels, and the notices "lost its connection" and "is reconnected".

### Summary of the change

The last notice of SocketDisconnectSentinel states the lost connection, its duration and that reconnecting did not work, without a question. It is true on both paths that lead to it: attempts used up, and a nudge that could not be delivered. Detection, nudges, limits and record are unchanged. Tier 1.

### Decision-point inventory

None. No decision changes.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

A person who would have answered yes is no longer asked. They can still ask for the session to be looked at or restarted.

### 3. Level-of-abstraction fit

Simplest sound route: the text itself, where the question stood.

### Framework generality

The words this watcher looks for are those of claude-code, as before. The new text names no program. Nothing changes for codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

If several notices come within a short time, another part joins them into one message with its own wording. That part is not touched here. The rule about the ending of health alerts does not judge this notice, because it goes to the system conversation directly.

### 6. External surfaces

One message to the person. No page, no route and no setting changes.

### 7. Multi-machine posture

Each machine watches its own sessions and sends its own notices, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The notice says what is known and hands over no check. Counted on 26 December 2026 in one agent's own watcher record since 22 November: 229 entries, 116 connections lost, 112 sessions back to work, and this notice once. The change rests on the audit, not on this one case.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is started, sent or stored.

### Evidence pointers

tests/unit/monitoring/SocketDisconnectSentinel.test.ts. Counted on 26 December 2026 in one agent's own watcher record since 22 November: 229 entries, 116 connections lost, 112 sessions back to work, and this notice once. The change rests on the audit, not on this one case.

### Seen before

- **Searched:** the watcher, everything that names it, the tests, the specifications, the sending road, what has landed on the file, and open changes.
- **Found:** the notices about a quiet session and a stuck context ask in the same way. They are changes of their own.
- **Differs:** a stuck context can hold a real decision, whether to restart. A lost connection holds none.

### Constitution check

One completed run, 113 standards, two possible points, both answered here; the code stays.

- **Does the person still have to ask for a look?** Yes, if they want one. Before this change nobody looked either unless they answered. The change makes the message honest, it adds no check. That the agent looks by itself is an aim of its own. It has an owner and was started on 26 December 2026 with a review of real cases.
- **Does the warning show a way?** The message names the session. The person can answer in their own words and ask for a restart, as before. The text gives no offer, because the program itself does nothing with an answer: the old question suggested a way that did not exist in this part of the program.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change. One Decision Card read the meaning of the new text on its own and added its last sentence.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. One text changes. Detection, nudges, their number and pauses, the record and the way the notice travels stay as they were.
2. Two paths lead to this text: the attempts are used up, or a nudge could not be delivered. The new words are true on both, and one case covers each.
3. The text does not say that nothing is needed, because the program does not know whether the person is waiting for the session. It does not say either that somebody is looking into it.
4. This notice stands once in the records that were searched. The change rests on the audit, not on that one case.
5. The older design paper of this watcher is corrected by the neighbouring change about stuck sessions, not here.

Tier 1. Runtime file: src/monitoring/SocketDisconnectSentinel.ts. Test file: tests/unit/monitoring/SocketDisconnectSentinel.test.ts.

- **Harm removed.** When a session loses its connection and cannot be reconnected, the person gets a notice that ends with "Want me to dig in?". Nobody looks unless they answer. It also says "my recovery attempts haven't worked", which is not true when the first nudge could not be delivered at all. Found by an audit of the places where Instar asks a person, 26 December 2026. In the watcher's own record of 229 entries since 22 November this notice stands once.
- **Smallest change.** One text. It says since when the connection is lost, that it could not be restored, and that the session may not be working.
- **Left out on purpose.** How a lost connection is found, the nudges, their number and pauses, the record, the way the notice travels, and the notices "lost its connection" and "is reconnected".
- **Over-block and under-block.** None. Nothing is refused.
- **Failure.** If the notice cannot be sent, the program notes it and goes on, as before.
- **Does the server wait?** No. One fixed text gets other words.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine watches its own sessions and sends its own notices, as before.
- **External surfaces.** One message to the person. No page, no route and no setting changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the watcher, everything that names it, the tests, the specifications, the sending road, what has landed on the file, and open changes.
- **Found:** the notices about a quiet session and a stuck context ask in the same way. They are changes of their own.
- **Differs:** a stuck context can hold a real decision, whether to restart. A lost connection holds none.

### Constitution check

One completed run, 113 standards, two possible points, both answered here; the code stays.

- **Does the person still have to ask for a look?** Yes, if they want one. Before this change nobody looked either unless they answered. The change makes the message honest, it adds no check. That the agent looks by itself is an aim of its own. It has an owner and was started on 26 December 2026 with a review of real cases.
- **Does the warning show a way?** The message names the session. The person can answer in their own words and ask for a restart, as before. The text gives no offer, because the program itself does nothing with an answer: the old question suggested a way that did not exist in this part of the program.

### Framework generality

The words this watcher looks for are those of claude-code, as before. The new text names no program. Nothing changes for codex-cli and gemini-cli.

## Member: After a long conversation is condensed, the agent is told how many older messages it does not see

- **Harm:** when a long conversation is condensed, the agent gets a text with the newest messages of the operator, those that are meant to last and those that hold a standing decision. All other older messages were left out without a word, and the text could still call itself whole. An agent could conclude that the operator never said something. Seen on 26 December 2026 in a long conversation.
- **Smallest change:** the messages left out by this choice are counted, each once, and the full text says the number and how to search them.
- **Left out on purpose:** which messages are chosen, their order, what is shortened for size and its own count, both size limits, and the short text, which already sends the agent to the full one.

### Summary of the change

buildParts returns leftOut: the distinct listed operator messages that stand in no part and are not reported as missing. assembleStandingPacket puts one line into the last section of the full packet when it is above zero, and counts that line in the size measurement. Tier 1.

### Decision-point inventory

None. The choice of messages is unchanged; its result is now counted.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The line tells the agent to search before it says that something was never said. Nothing forces it to. The number covers the messages listed for this conversation on this machine.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that makes the choice also counts what it leaves out.

### Framework generality

The full text is built the same way for every framework that gets it. No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The count for size stays separate: a message that was chosen and then shortened is not counted again. The packet for a fold is built from the same parts and does not show the line. The check of the finished text runs as before.

### 6. External surfaces

One line in the full text an agent reads after a compaction. No route, setting or stored data changes. The line holds a number and no words of anybody.

### 7. Multi-machine posture

Each machine builds the text from its own record of the conversation, as before. The number therefore speaks of the available history on that machine. Nothing is sent between machines.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

What the agent does not see is named, with the way to find it. Checked on 26 December 2026: the search named in the line finds messages of the operator by their words within one conversation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/context-layer-standing-packet.test.ts. Checked on 26 December 2026: the search named in the line finds messages of the operator by their words within one conversation.

### Seen before

- **Searched:** the packet and its tests, what landed on the file, open changes, and the ways to search one conversation.
- **Found:** changes of 25 and 26 December decide which messages come first; one of them already counts what is shortened for size.
- **Differs:** none counts what the choice itself leaves out.

### Constitution check

One completed run, 113 standards, three possible points. One changed the text, two are answered.

- **Recall Is by Meaning, Not by Word-Match.** Right in what matters: a word search without a hit proves nothing. The line now says so. The search by meaning is not named instead, because it is not switched on for every agent, and the line would then lead to an error.
- **No Manual Work.** The agent has to do the search itself. That is so on purpose: only the agent knows when it is about to say that something was never said, and a search on every compaction would bring back messages nobody asked for. Before, the agent did not even know that something was missing.
- **Never Silently Cut the Data a Decision Depends On.** True for another text, the packet of a fold, which uses the same parts and does not show the number. This change is about the text after a compaction. The number is now returned to every user of these parts, and the owner of the fold packet has been given the point.

### Second-pass review

**Reviewer:** No Security Stalls, which did not write the change, read the code. Context Budget, the owner of the packet, read the meaning and ran the new code on copies of real conversations. Claude Builder Three wrote the change and this summary of both readings.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is in the runs named in this record, not in this reading.

1. Which messages are chosen is untouched. Each listed message counts once; the ones quoted, named or reported missing are left out of the number.
2. The new line is part of the size measurement, so it cannot push the packet over its limit.
3. With the line, "Nothing: this is the whole packet." falls away. Without it the old text stays.
4. The two other users of buildParts do not read the new number.
5. On a copy of a long conversation, what is shown, shortened, counted for size and left out adds up exactly to all listed messages.

Tier 1. Runtime file: src/monitoring/contextLayers/standingPacket.ts. Test file: tests/unit/context-layer-standing-packet.test.ts.

- **Harm removed.** When a long conversation is condensed, the agent gets a text with the newest messages of the operator, those that are meant to last and those that hold a standing decision. All other older messages were left out without a word, and the text could still call itself whole. An agent could conclude that the operator never said something. Seen on 26 December 2026 in a long conversation.
- **Smallest change.** The messages left out by this choice are counted, each once, and the full text says the number and how to search them.
- **Left out on purpose.** Which messages are chosen, their order, what is shortened for size and its own count, both size limits, and the short text, which already sends the agent to the full one.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: the line tells the agent to search; nothing forces it to.
- **Failure.** If a chosen message can no longer be read, it keeps its own line, as before, and is not counted a second time. If no message is listed, the older line says so and no number is given.
- **Does the server wait?** No. Two sets are built from lists that are already in memory.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine builds the text from its own record of the conversation, as before. The number therefore speaks of the available history on that machine. Nothing is sent between machines.
- **External surfaces.** One line in the full text an agent reads after a compaction. No route, setting or stored data changes. The line holds a number and no words of anybody.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the packet and its tests, what landed on the file, open changes, and the ways to search one conversation.
- **Found:** changes of 25 and 26 December decide which messages come first; one of them already counts what is shortened for size.
- **Differs:** none counts what the choice itself leaves out.

### Constitution check

One completed run, 113 standards, three possible points. One changed the text, two are answered.

- **Recall Is by Meaning, Not by Word-Match.** Right in what matters: a word search without a hit proves nothing. The line now says so. The search by meaning is not named instead, because it is not switched on for every agent, and the line would then lead to an error.
- **No Manual Work.** The agent has to do the search itself. That is so on purpose: only the agent knows when it is about to say that something was never said, and a search on every compaction would bring back messages nobody asked for. Before, the agent did not even know that something was missing.
- **Never Silently Cut the Data a Decision Depends On.** True for another text, the packet of a fold, which uses the same parts and does not show the number. This change is about the text after a compaction. The number is now returned to every user of these parts, and the owner of the fold packet has been given the point.

### Framework generality

The full text is built the same way for every framework that gets it. No difference between claude-code, codex-cli and gemini-cli.

## Member: The report of abandoned edits names only copies with edits

- **Harm:** the report of edits that a session left behind named copies in which nothing was left behind. On 26 December 2026 seven entries of the first report had no changed and no new file. Such a list comes again whenever a finished copy waits, and its reader can overlook the one entry that matters.
- **Smallest change:** the report asked the question of the clean-up: may this copy be deleted? That is rightly answered with no when a copy holds only an ignored file, such as a cache. The report now asks one thing more: is there a changed or a new file? If not, the copy is not named.
- **Left out on purpose:** the clean-up and everything it keeps; how long a copy must rest before it is named; who gets the report; every switch. Nothing is deleted by this change.

### Summary of the change

hasUncommittedWork first asks isClean as before. If the copy is not clean, it reads git status directly and answers yes only for a changed or a new file. A failed reading answers yes.

### Decision-point inventory

One: did somebody leave edits here? It was answered with the question of the clean-up and now has its own answer.

### 1. Over-block

None is added. The report names fewer copies and refuses nothing.

### 2. Under-block

A copy that holds only ignored files is no longer reported, even if a person would have wanted one of them; the clean-up still keeps that copy. A copy with an ignored file and only the records of the commit check or loose state files beside it is still reported, as today, because git names those as new files.

### 3. Level-of-abstraction fit

Simplest sound route: the function that answers the question for the report, so that the clean-up is not touched.

### Framework generality

The same for every engine: the server looks at work copies, not at sessions.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The clean-up uses the same isClean and is unchanged.

### 6. External surfaces

A shorter report for its reader, and a smaller count on the status page of this look.

### 7. Multi-machine posture

Each machine looks at its own copies and reports them itself, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

The report names copies with a changed or a new file. What the clean-up keeps is unchanged. After the installation the next report is read once: it must hold no entry without a changed or a new file, unless the state of that copy could not be read.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or further try is added.

### Evidence pointers

tests/unit/orphanedWorkGit.test.ts. After the installation the next report is read once: it must hold no entry without a changed or a new file, unless the state of that copy could not be read.

### Seen before

- **Searched:** the look for abandoned edits, the function of the clean-up it borrows, the worker that runs it, every other caller, open pull requests and waiting changes.
- **Found:** the seven entries carry the same mark as a copy with an empty list of changes. On made-up copies a finished commit with one ignored file gave exactly this entry. Which file it was in the seven real copies was not looked up.
- **Set aside:** changing the borrowed function. For deleting, its care is right.
- **Differs:** nothing for the clean-up, which still asks its own question.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named one point; it is answered here.

- **Verify the State, Not Its Symbol.** It concerns a copy whose state cannot be read. It stays in the report, as today, so that it is not passed over in silence. After this change such an entry is the only one that can show no changed and no new file, so a reader can tell it apart. Own words for it would need a change in a second file for a case that was never seen; the reader of the meaning agreed to leave them out. The paper names it.

### Second-pass review

**Reviewer:** echo-no-security-stalls for the code, echo-disk-steward for the meaning; none of them the author
**Verdict:** PASS on the code

- Both read on 26 December 2026, on head 4a196985. Both PASS, on the code and on the meaning.
- Code: the state is read directly, a failed reading stays reported, and the clean-up with every removal is untouched. The reader named one rest without a condition: a copy with an ignored file and only records of the commit check or loose state files is still reported, as today. It stands under the limits.
- Meaning: the clean-up lists ignored files itself before every removal, so nothing is lost when the report is silent about them. The reader would have liked the words "could not be read" for an unreadable copy and agreed to leave them out, because that needs a second file and was never seen.

Tier 1. Runtime file: src/monitoring/orphanedWorkGit.ts. Test file: tests/unit/orphanedWorkGit.test.ts.

- **Harm removed.** The report of edits that a session left behind named copies in which nothing was left behind. On 26 December 2026 seven entries of the first report had no changed and no new file. Such a list comes again whenever a finished copy waits, and its reader can overlook the one entry that matters.
- **Smallest change.** The report asked the question of the clean-up: may this copy be deleted? That is rightly answered with no when a copy holds only an ignored file, such as a cache. The report now asks one thing more: is there a changed or a new file? If not, the copy is not named.
- **Left out on purpose.** The clean-up and everything it keeps; how long a copy must rest before it is named; who gets the report; every switch. Nothing is deleted by this change.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a copy that holds only ignored files is no longer named; it is still kept by the clean-up.
- **Failure.** If the state of a copy cannot be read, the copy stays in the report, so that it is not passed over in silence. Its entry then shows no changed and no new file.
- **Does the server wait?** No new wait. One more reading of the state, only for a copy that is not clean, in the worker that already does this look.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks at its own copies and reports them itself, as before.
- **External surfaces.** A shorter report for its reader, and a smaller count on the status page of this look.
- **Rollback.** Revert the commit. Nothing is stored in a new form.

### Seen before

- **Searched:** the look for abandoned edits, the function of the clean-up it borrows, the worker that runs it, every other caller, open pull requests and waiting changes.
- **Found:** the seven entries carry the same mark as a copy with an empty list of changes. On made-up copies a finished commit with one ignored file gave exactly this entry. Which file it was in the seven real copies was not looked up.
- **Set aside:** changing the borrowed function. For deleting, its care is right.
- **Differs:** nothing for the clean-up, which still asks its own question.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named one point; it is answered here.

- **Verify the State, Not Its Symbol.** It concerns a copy whose state cannot be read. It stays in the report, as today, so that it is not passed over in silence. After this change such an entry is the only one that can show no changed and no new file, so a reader can tell it apart. Own words for it would need a change in a second file for a case that was never seen; the reader of the meaning agreed to leave them out. The paper names it.

### Framework generality

The same for every engine: the server looks at work copies, not at sessions.

## Member: Notices about a quiet session say what is known and ask nothing

- **Harm:** when the screen of a session stands still, the person gets a notice that ends with a question such as "Want me to check?". Nobody looks unless they answer, so the check is handed to the person. In the agent's own message log 39 such notices were found between 1 November and 26 December 2026. In the watcher's own record 557 of 587 sessions judged stuck were flagged again later, which needs a change on the screen in between. Found by an audit of the places where Instar asks a person, 26 December 2026.
- **Smallest change:** three texts in one file end without a question. Two of them say that nothing is needed unless the person is waiting for the session. The third says that the restart did not work and that the session may not be working.
- **Left out on purpose:** when and how often a notice is sent, the nudge, the checks before a notice, the setting for automatic restart, the way a notice travels, and the notice that joins several sessions.

### Summary of the change

ActiveWorkSilenceSentinel ends its three notices without a question. The unchanged working screen and the still screen say that nothing is needed unless the person is waiting; the failed restart says only what is known. Comments and two private names say "tell" instead of "ask". Conditions, limits, nudge and restart are unchanged. Tier 1.

### Decision-point inventory

None. No decision changes.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

A person who would have answered yes is no longer asked. They can still ask for the session to be looked at. The program does not look by itself; that is not part of this change.

### 3. Level-of-abstraction fit

Simplest sound route: the texts themselves, where the question stood.

### Framework generality

The notice names the session, not the program in it. No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The message check judges these notices as ordinary replies, because they carry no mark as a health alert. Its rule about the ending of health alerts does not apply to them; the specification said otherwise and is corrected. The notice that joins several sessions keeps its own wording and is not touched.

### 6. External surfaces

Three messages to the person. No page, no route and no setting changes.

### 7. Multi-machine posture

Each machine watches its own sessions and sends its own notices, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The notices say what is known and hand over no check. Counted on 26 December 2026 in one agent's own records: 39 notices with the question since 1 November; 587 sessions judged stuck since 22 November, 557 of them flagged again later. The record does not say whether a session went on by itself, after a restart or after a message.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is started, sent or stored.

### Evidence pointers

tests/unit/ActiveWorkSilenceSentinel-honest.test.ts, tests/unit/monitoring/ActiveWorkSilenceSentinel.test.ts. Counted on 26 December 2026 in one agent's own records: 39 notices with the question since 1 November; 587 sessions judged stuck since 22 November, 557 of them flagged again later. The record does not say whether a session went on by itself, after a restart or after a message.

### Seen before

- **Searched:** the watcher, everything that names it, the tests, the specifications, the sending route and the message check, what has landed on the file, and open changes.
- **Found:** four other notices ask in the same way: a lost connection, a stuck context, several sessions in one notice, and a part that stopped working. They are changes of their own.
- **Differs:** some of those can hold a real decision for the person, for example whether to restart. These three hold none.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Does the person still have to ask for the check?** Yes, if they want one. Before this change nobody looked either unless the person answered; the question only made it sound as if the agent was about to. The change makes the message honest, it does not add a check. That the agent looks by itself is a separate aim. It has been handed to the project that gives out the work, which names an owner for it.
- **Should a notice that needs nothing be sent at all?** This change does not decide that. The notice existed before; when and how often it is sent stays the same. It does carry something the person may want to know: a session they are waiting for may stand still.
- **Is work put off without a trace?** The point was fair. Two pieces were named in the review without an owner: the look by the agent itself, and the old example in the agents' own instructions. Both were handed over in writing on 26 December 2026, before this package was sealed.
- **Are the statements about the owner's approval traced?** The specification names the approval of the earlier wording with its source, and that line stays. The source of the later request is kept with the order for this change. Public papers of this project carry no message numbers and no quotes of people.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change. One Decision Card read the meaning of the three texts on its own. Both PASS.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Three texts change. No condition, limit, counter or order of steps changes: how often and when a notice is sent stays as it was.
2. The owner approved the earlier wording on 12 June 2026, including this question. It is changed because of his later request not to be asked; he is told afterwards. The specification keeps the line about the old approval and says below it that it was for the earlier wording.
3. The rule about the ending of health alerts does not apply to these notices, because they are sent without that mark. The specification said the opposite and is corrected. Ladder Operations checked this in the code.
4. The third text does not say that nothing is needed, because after a failed restart that is not known.
5. Open after this change: nobody asks any more, but the agent does not look by itself either. That stays an aim of its own and was handed over for an owner on 26 December 2026.
6. The instructions that agents get about this watcher still quote the old question as an example, in src/scaffold/templates.ts and src/core/PostUpdateMigrator.ts. The example is out of date with this change; the correction was handed over as work of its own on the same day.
7. In the specification one quoted notice of another part, the promise watcher, is now described instead of quoted, with the place of its exact text. That notice itself is unchanged.

Tier 1. Runtime file: src/monitoring/ActiveWorkSilenceSentinel.ts. Test file: tests/unit/ActiveWorkSilenceSentinel-honest.test.ts, tests/unit/monitoring/ActiveWorkSilenceSentinel.test.ts.

- **Harm removed.** When the screen of a session stands still, the person gets a notice that ends with a question such as "Want me to check?". Nobody looks unless they answer, so the check is handed to the person. In the agent's own message log 39 such notices were found between 1 November and 26 December 2026. In the watcher's own record 557 of 587 sessions judged stuck were flagged again later, which needs a change on the screen in between. Found by an audit of the places where Instar asks a person, 26 December 2026.
- **Smallest change.** Three texts in one file end without a question. Two of them say that nothing is needed unless the person is waiting for the session. The third says that the restart did not work and that the session may not be working.
- **Left out on purpose.** When and how often a notice is sent, the nudge, the checks before a notice, the setting for automatic restart, the way a notice travels, and the notice that joins several sessions.
- **Over-block and under-block.** None. Nothing is refused.
- **Failure.** If the notice cannot be sent into the conversation of the session, it goes into the general system conversation, as before.
- **Does the server wait?** No. The same three texts get other words.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine watches its own sessions and sends its own notices, as before.
- **External surfaces.** Three messages to the person. No page, no route and no setting changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the watcher, everything that names it, the tests, the specifications, the sending route and the message check, what has landed on the file, and open changes.
- **Found:** four other notices ask in the same way: a lost connection, a stuck context, several sessions in one notice, and a part that stopped working. They are changes of their own.
- **Differs:** some of those can hold a real decision for the person, for example whether to restart. These three hold none.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Does the person still have to ask for the check?** Yes, if they want one. Before this change nobody looked either unless the person answered; the question only made it sound as if the agent was about to. The change makes the message honest, it does not add a check. That the agent looks by itself is a separate aim. It has been handed to the project that gives out the work, which names an owner for it.
- **Should a notice that needs nothing be sent at all?** This change does not decide that. The notice existed before; when and how often it is sent stays the same. It does carry something the person may want to know: a session they are waiting for may stand still.
- **Is work put off without a trace?** The point was fair. Two pieces were named in the review without an owner: the look by the agent itself, and the old example in the agents' own instructions. Both were handed over in writing on 26 December 2026, before this package was sealed.
- **Are the statements about the owner's approval traced?** The specification names the approval of the earlier wording with its source, and that line stays. The source of the later request is kept with the order for this change. Public papers of this project carry no message numbers and no quotes of people.

### Framework generality

The notice names the session, not the program in it. No difference between claude-code, codex-cli and gemini-cli.

## Member: Several notices about stuck sessions keep their own words

- **Harm:** when several background sessions got into trouble at once, the notice gave one fixed cause for all of them. On 22 December 2026 this happened with four batches, one of them sent. All were lost connections, and the text spoke of sessions that went quiet. It also dropped a real question when one session had one. A second text offered to look into a failed restart, though the watcher takes no further step.
- **Smallest change:** the notice lists the text of each watcher unchanged, one line each. The text about a failed restart says what happened and asks nothing.
- **Left out on purpose:** when a session is restarted, which notices are switched on, how long notices are collected, where they go, and the text of a single notice from any other watcher. The question about a restart that is switched off stays word for word.

### Summary of the change

SentinelNotifier.ts keeps one notice for each watcher and session, joins their own texts under a heading with the number of sessions, and splits only above 3,500 characters, between whole notices. ContextWedgeSentinel.ts states a failed restart as a fact. Tier 1, the lightest of the review levels: two texts and how they are joined, undone by a revert.

### Decision-point inventory

None. The notifier passes on what the watchers say; it decides nothing and holds nothing back.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A single notice longer than Telegram accepts still goes out whole. If Telegram refuses it, the log says so, as before. The texts of the watchers are about 200 characters long.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that joins the notices, and the one place that writes the text about a failed restart.

### Framework generality

No difference: the notice is put together in the server, whichever framework the session runs on, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The three watchers send through the same place, so a change in one of their texts shows up in the joined notice by itself. Two watchers on one session no longer replace each other. The quiet feed and the switch for these notices work as before, now for each part of a split batch.

### 6. External surfaces

The text of the joined notice in Telegram and the text about a failed restart. In the log a session that two watchers report is named once, and a split batch leaves one line for each part. No route, setting or stored format changes.

### 7. Multi-machine posture

Each machine collects and sends the notices of its own sessions, as before. When another machine holds the connection to Telegram, the finished text is handed over unchanged. Nothing new is stored or shared.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

Each notice says what really happened to its session. The log of the watchers was counted by day, kind and number of sessions, without reading a text: four joined batches on 22 December 2026, all from lost connections, one sent, two kept quiet and one that failed to send. The full green run was made on head a255df3d. The sealed change agrees with that head in every file under src and tests; since then only the two texts of the spec silently-stopped-trio changed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added. The number of messages stays one unless the text is too long for one.

### Evidence pointers

tests/unit/monitoring/SentinelNotifier.test.ts, tests/unit/monitoring/ContextWedgeSentinel.test.ts, tests/integration/context-wedge-sentinel-wiring.test.ts, tests/integration/silently-stopped-trio-wiring.test.ts. The log of the watchers was counted by day, kind and number of sessions, without reading a text: four joined batches on 22 December 2026, all from lost connections, one sent, two kept quiet and one that failed to send. The full green run was made on head a255df3d. The sealed change agrees with that head in every file under src and tests; since then only the two texts of the spec silently-stopped-trio changed.

### Seen before

- **Searched:** every sender of the shared notice, every test that holds one of the two texts, the specs of both watchers, open pull requests and the history of both files.
- **Found:** three senders, one place that joins the notices, no spec that prescribes the joined text. One spec quoted old single notices that ended in a question; it now says what a notice must hold and leaves the words to the watchers.
- **Not a repeat:** a separate change rewrites the texts of the silence watcher itself. It does not touch the joined notice, and its new texts will appear there as they are.
- **Honest limit:** no failed restart of a session with a stuck conversation is in the log since 20 November 2026. That text is corrected from the code and shown by a test.

### Constitution check

One completed run, 113 standards, five possible points, all answered. After the run the spec and its overview were brought in line; no code changed.

- **Can a burst send any number of messages?** No. A batch keeps at most one notice for each watcher and session. There are three watchers, so a batch is limited by the number of sessions that run on the machine. The burst case holds 61 notices, and they go out as three messages. Everything that fits stays one message, as before.
- **Why 3,500 characters?** Telegram refuses a message over 4,096 characters. The rest is room for marks that are added on the way out. A list between the two limits is split although it might just fit; that costs one more message and never a lost one.
- **Can a newer notice hide an open question?** Not one of another watcher: that was the old fault and is now closed. A newer notice of the same watcher on the same session replaces the older one, as before, for example "is back" after "lost its connection". The watcher of blocked conversations reports a blocked session only once, so its question is not replaced by a second one.
- **Refused or failed?** The watcher is only told that the restart did not succeed, not why. "Did not work" is true in both cases, and the text claims no more than that.
- **Does the notice name a way forward?** Only in part. It names the session and its trouble, but no button and no command. It no longer offers help that nothing in the code would give. A restart that needs the owner's word is still asked for. The two sister notices, about silence and lost connections, end the same way, so a common way forward belongs in one change for all three.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code of the draft on 26 December 2026. One Decision Card, a session that did not write it either, read the texts on the same day.

**Verdict:** PASS on the code, without a condition; PASS on the texts

1. There is one entry for each watcher and session, so two watchers no longer overwrite each other. A repeat of the same watcher replaces its own older text.
2. The split cuts only between notices, and one notice always goes out whole.
3. Every part records its own outcome with exactly the sessions it names. A failure in one part no longer loses the next ones.
4. Nothing is reworded on the way, and a real question stays one.
5. One Decision Card asked for a clearer sentence about a failed restart, because the first draft did not say what it means for the reader. The sentence was taken over word for word. It also covers a restart that was refused at the start.

Tier 1. Runtime file: src/monitoring/ContextWedgeSentinel.ts, src/monitoring/SentinelNotifier.ts, docs/specs/silently-stopped-trio.md, docs/specs/silently-stopped-trio.eli16.md. Test file: tests/unit/monitoring/SentinelNotifier.test.ts, tests/unit/monitoring/ContextWedgeSentinel.test.ts, tests/integration/context-wedge-sentinel-wiring.test.ts, tests/integration/silently-stopped-trio-wiring.test.ts.

- **Harm removed.** When several background sessions got into trouble at once, the notice gave one fixed cause for all of them. On 22 December 2026 this happened with four batches, one of them sent. All were lost connections, and the text spoke of sessions that went quiet. It also dropped a real question when one session had one. A second text offered to look into a failed restart, though the watcher takes no further step.
- **Smallest change.** The notice lists the text of each watcher unchanged, one line each. The text about a failed restart says what happened and asks nothing.
- **Left out on purpose.** When a session is restarted, which notices are switched on, how long notices are collected, where they go, and the text of a single notice from any other watcher. The question about a restart that is switched off stays word for word.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a single notice longer than Telegram accepts still goes out whole and is recorded as failed when Telegram refuses it, as before; the texts of the watchers are about 200 characters long.
- **Failure.** If one part of a split batch cannot be sent, the log records that part as failed with exactly its sessions, and the next part is still sent.
- **Does the server wait?** No. The notice is put together in the same step as before. Only a batch over 3,500 characters is sent in more than one message, one after the other.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine collects and sends the notices of its own sessions, as before. When another machine holds the connection to Telegram, the finished text is handed over unchanged. Nothing new is stored or shared.
- **External surfaces.** The text of the joined notice in Telegram and the text about a failed restart. In the log a session that two watchers report is named once, and a split batch leaves one line for each part. No route, setting or stored format changes.
- **Rollback.** Revert the commit. Nothing is stored in a new form.

### Seen before

- **Searched:** every sender of the shared notice, every test that holds one of the two texts, the specs of both watchers, open pull requests and the history of both files.
- **Found:** three senders, one place that joins the notices, no spec that prescribes the joined text. One spec quoted old single notices that ended in a question; it now says what a notice must hold and leaves the words to the watchers.
- **Not a repeat:** a separate change rewrites the texts of the silence watcher itself. It does not touch the joined notice, and its new texts will appear there as they are.
- **Honest limit:** no failed restart of a session with a stuck conversation is in the log since 20 November 2026. That text is corrected from the code and shown by a test.

### Constitution check

One completed run, 113 standards, five possible points, all answered. After the run the spec and its overview were brought in line; no code changed.

- **Can a burst send any number of messages?** No. A batch keeps at most one notice for each watcher and session. There are three watchers, so a batch is limited by the number of sessions that run on the machine. The burst case holds 61 notices, and they go out as three messages. Everything that fits stays one message, as before.
- **Why 3,500 characters?** Telegram refuses a message over 4,096 characters. The rest is room for marks that are added on the way out. A list between the two limits is split although it might just fit; that costs one more message and never a lost one.
- **Can a newer notice hide an open question?** Not one of another watcher: that was the old fault and is now closed. A newer notice of the same watcher on the same session replaces the older one, as before, for example "is back" after "lost its connection". The watcher of blocked conversations reports a blocked session only once, so its question is not replaced by a second one.
- **Refused or failed?** The watcher is only told that the restart did not succeed, not why. "Did not work" is true in both cases, and the text claims no more than that.
- **Does the notice name a way forward?** Only in part. It names the session and its trouble, but no button and no command. It no longer offers help that nothing in the code would give. A restart that needs the owner's word is still asked for. The two sister notices, about silence and lost connections, end the same way, so a common way forward belongs in one change for all three.

### Framework generality

No difference: the notice is put together in the server, whichever framework the session runs on, claude-code, codex-cli or gemini-cli.
