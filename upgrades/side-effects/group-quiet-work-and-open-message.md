# Side-Effects Review — Group: quiet work goes on, and an open message outlives its computer

**Version / slug:** `group-quiet-work-and-open-message`

**Change class:** correction — corrects: observed: a report (0cb32aad) of 25 December 2026, 03:46 UTC, of a session that was closed after 15 minutes at its prompt although its long piece of work still had 28 hours to go; on 25 December 2026 reading the code showed that a message fetched by the leading machine is known to no other machine that would give it in again, if the leading one goes away before the answer — surface: the closing of idle sessions and what a machine does with open messages when it takes the lead

1. **Harm, one per member:** (1) An agent had been told to work by itself for a long time. After a restart of the machine its session waited at the prompt for 15 minutes and was then closed, although 28 hours of the work were left. The server had asked only a file whether the session belongs to a conversation, and the file had no entry. One case on 25 December 2026, reported twice. (2) The leading computer fetches the messages from Telegram, which hands each one out once. If that computer goes away after fetching a message and before the answer, nobody gives the message in again. Found on 25 December 2026 by reading the code; no message is known to have been lost this way.
2. **Smallest change:** (1) If none of the message services knows the session, the server uses the conversation number that the session itself carries. (2) The newest rows of every conversation are already sent to the other computers every few seconds, but nothing read that copy. The rows now say who wrote them, and a computer that takes the lead takes over from there what a person wrote since the last answer, once, as one entry in its own list of open messages.
3. **Left out:** (1) The two time limits, how a session is closed, and why the file had lost the entry. That nothing brought the session back for an hour is a separate matter. (2) A new store; messages typed in the app; a computer that takes the lead right after its own restart, because its copy is still empty; and what was written in the last seconds before the old one went away.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One shared lookup of the number a session carries itself; the message services are still asked first | group-quiet-work-and-open-message.md | upgrades/side-effects/quiet-work-and-open-message.eli16.md |
| The copy of the newest rows is read when a machine takes the lead; taken over once, with one delivery | group-quiet-work-and-open-message.md | upgrades/side-effects/quiet-work-and-open-message.eli16.md |

Both members change src/commands/server.ts, in places that have nothing to do with each other (the lookup of a session's conversation, and the look at open messages); git joins them without a conflict. All other files belong to one member each. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A session that was cut loose from its conversation by hand may stay open for up to a day instead of 15 minutes. A message that is over an hour old is not taken over, and if two people write in one conversation only what the last of them wrote is.
2. **Under-block:** A session that carries no number keeps the short limit, as before. A message can reach a session twice, for example when the answer went out in the last seconds before the copy had it. What was written in those last seconds, or while the copy was empty, is still lost.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members: they share src/commands/server.ts, but no function. The message services are asked first, in the old order, because the owner may have linked a session to another conversation on purpose; a job session never counts by its number. The look at open messages, the one more delivery and the mark for a repeat are the existing ones. The entry has the key of the message itself, so a message that Telegram hands out again shares it.
6. **External surfaces:** A long piece of work no longer ends without a word when the entry of its session is lost; A message sent just before the main computer went away gets its answer after another one has taken over; in rare cases there are two answers.
7. **Multi-machine posture:** the check for idle sessions looks only at sessions of its own machine. The open message is about several computers: only the one that leads looks into the copy it was sent.
8. **Rollback cost:** revert the commit, or one member's files. No migration: nothing is stored differently.

## Framework generality

No difference: every session carries its number, and messages between computers have no branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added. In the existing pass over open messages a message is taken over at most once on a machine and has one delivery left.

## Tests

- The idle session: without the repair exactly the six planned cases of 28 fail; with it, joined with main, 589 of 589 cases of 11 files pass (564 unit, 8 integration, 17 end to end), none skipped; that run was made together with another waiting change.
- The new leader: with its effects taken out exactly the seven cases fail that were written down before the run, and with the old key of the entry exactly the two; with the change, joined with main, 143 files pass (2,781 unit, 205 integration and 195 end to end cases); nine cases in two files the change does not touch did not run. The end to end cases run two machines in one test over the real connection; no two real computers were tried.

## 6b. Operator-surface quality

No new button; one new line in the log of the server.

## 6c. Delight the user

Long work is not cut off, and nobody waits for an answer to a message that was forgotten.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure guard, for the message that is taken over. No new loop or timer. A message is taken over at most once on a machine and has one delivery left, held by cases in tests/unit/leaderTail.test.ts and tests/e2e/new-leader-unanswered-message.test.ts.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 25 December 2026, all five runs completed; every point is answered in the member's record: one run for the idle session, 112 standards, one possible point, four runs for the new leader, 112 standards, ten possible points in the last one.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: An idle session with active work is not closed

- **Harm:** an agent had been told to work by itself for a long time. After a restart of the machine its session waited at the prompt for 15 minutes and was then closed, although 28 hours of the work were left. Sessions that belong to a conversation may wait a whole day. The server asked only a file whether this one belongs to a conversation, the file had no entry, and so the short limit counted.
- **Smallest change:** if none of the message services knows the session, the server now uses the conversation number that the session itself carries.
- **Left out on purpose:** the two time limits, how a session is closed, and why the file had lost the entry. That nothing brought the session back for an hour is a separate matter.

### Summary of the change

The idle check and the reap guard fall back to the topic id on the running session record when no adapter knows the session. Tier 1, one small shared function, wired in two places of the server start.

### Decision-point inventory

None added.

### 1. Over-block

A session cut loose by hand may stay open for up to a day.

### 2. Under-block

None known.

### 3. Level-of-abstraction fit

Simplest sound route: the two lookups in the server start are where both checks get their answer; the checks themselves are not changed.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Every session carries the number.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands on the change that recognises a running session by the same number and shares its rule.

### 6. External surfaces

A long piece of work no longer ends without a word in this case.

### 7. Multi-machine posture

The check looks only at sessions of its own machine, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A session that belongs to a conversation is treated as such even if the entry is lost. One case on 25 December 2026, reported twice: closed after 15 minutes at the prompt with 28 hours of work left. On another machine every running conversation session that was looked at carried the number.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop and no new entry in any file.

### Evidence pointers

tests/unit/session-topic-binding-fallback.test.ts, with the existing cases in tests/unit/localTopicSessions.test.ts and tests/e2e/autonomous-liveness-reconciler-lifecycle.test.ts. One case on 25 December 2026, reported twice: closed after 15 minutes at the prompt with 28 hours of work left. On another machine every running conversation session that was looked at carried the number.

### Seen before

- **Searched:** every place in the server that asks which conversation a session belongs to, and open changes that touch it.
- **Found:** the number on the running session already counts in the check that starts lost work again. The two places that decide about closing did not use it.
- **Differs:** the message services are still asked first, because the owner may have linked a session to another conversation on purpose.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests, but the tests ran separately; both results stand in this record. The real idle check closes the session when no conversation is found, which is the reported case, and keeps the same session when its record carries the number.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session. It did not write the source code, but it set the place and the order of the lookup beforehand, and it wrote part of the tests itself. The independent reading is therefore the one before the package is accepted.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The first version searched the list of running sessions. Without the async mode that asks the terminal program once per session, for every session every few seconds. It now uses the lookup that reads the records held in memory.
2. The first tests failed without the repair only because a function was missing. Now the same session is closed when no conversation is found and kept when its record carries the number.
3. The message services are asked first, in the old order. A job session never counts by its number.
4. Known price: a session cut loose by hand may stay open for up to a day.

**Set onto S877 on 25 December 2026, by Claude Builder Two, on the order of Increasing Throughput.** The first heads (f5ff0d94, c59f6809) stood on an older draft of S877 and conflicted with its tested head in three files. Only the change's own difference in three files was put on that tested head (55f2e3af); server.ts and localTopicSessions.ts carry the same added and removed lines as before. New heads: fix b6cfd294, red 80f3d730.

One test changed. It waited a fixed 600 ms, without looking whether the monitor had asked at all. It now waits until the monitor has been given the conversation number four times, so three passes have finished with the session still open. For this reason six cases fail without the repair, no longer five. Only one of the six, "server.ts asks the record at both places, after every adapter", speaks about the old state; the other five call the new function, which does not exist without the repair, so their failing proves nothing. The harm is shown by a case that passes in both versions: with no conversation found, the real idle monitor closes a session after its short limit. The verdict above was given on the first heads; the new heads were read by Ladder Operations, which wrote none of it: PASS on the code, 25 December 2026, 17:21, by reading, without a test run.

Tier 1. Runtime file: src/commands/server.ts and src/monitoring/localTopicSessions.ts. Test file: tests/unit/session-topic-binding-fallback.test.ts, with the existing cases in tests/unit/localTopicSessions.test.ts and tests/e2e/autonomous-liveness-reconciler-lifecycle.test.ts.

- **Harm removed.** An agent had been told to work by itself for a long time. After a restart of the machine its session waited at the prompt for 15 minutes and was then closed, although 28 hours of the work were left. Sessions that belong to a conversation may wait a whole day. The server asked only a file whether this one belongs to a conversation, the file had no entry, and so the short limit counted.
- **Smallest change.** If none of the message services knows the session, the server now uses the conversation number that the session itself carries.
- **Left out on purpose.** The two time limits, how a session is closed, and why the file had lost the entry. That nothing brought the session back for an hour is a separate matter.
- **Over-block and under-block.** A session that was cut loose from its conversation by hand can now stay open for up to a day instead of 15 minutes.
- **Failure.** If the session has no number, nothing changes: the short limit counts, as before.
- **Does the server wait?** No. The number is read from what the server already holds in memory; no other program is asked.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The check looks only at sessions of its own machine, as before.
- **External surfaces.** A long piece of work no longer ends without a word in this case.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place in the server that asks which conversation a session belongs to, and open changes that touch it.
- **Found:** the number on the running session already counts in the check that starts lost work again. The two places that decide about closing did not use it.
- **Differs:** the message services are still asked first, because the owner may have linked a session to another conversation on purpose.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests, but the tests ran separately; both results stand in this record. The real idle check closes the session when no conversation is found, which is the reported case, and keeps the same session when its record carries the number.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Every session carries the number.

## Member: A new leading machine takes over the message the last one left unanswered

- **Harm removed.** The leading computer fetches the messages from Telegram. Telegram hands each one out once. If that computer goes away after fetching a message and before the answer, and the conversation ran on it too, nobody gives the message in again: its note went down with it. Found on 25 December 2026 by reading the code; no message is known to have been lost this way.
- **Smallest change.** The leading computer already sends the newest rows of every conversation to the others every few seconds, but nothing read that copy. The rows now say who wrote them. A computer that takes the lead looks there for what a person wrote since the last answer, in conversations that changed computers since, and enters it as one entry in its own list of open messages. Everything after that exists: the look for an answer, one more delivery, the mark that it is a repeat.
- **Left out on purpose.** A new store; messages typed in the app; a computer that takes the lead right after its own restart, because its copy is still empty; and what was written in the last seconds before the old one went away.

### Over-block and under-block

A message can reach a session twice: when the answer went out in the last seconds, before the copy had it; when the old leading computer comes back, leads again and finds its own note, and nothing has been sent in that conversation yet; when a third computer takes the lead within the hour; or when Telegram hands the message out again, before or after it was taken over. For that last case the entry has the key of the message itself, so both share one entry and one budget of runs. A repeat is marked when it goes into a running session, so that the agent looks first whether the work was already begun. It is not marked when a new session starts with it, or when it had to wait in the queue for messages. Any line of the agent in that conversation ends it. A stop said in other words than the fixed ones can be given in again too. A person's last word that needed no answer, such as "thanks", can be given in once more too. If two people write in one conversation, only what the last of them wrote is taken over. What is over an hour old is left out, and the repeat says that earlier messages may be missing. Messages typed in the app are left out, because a repeat cannot carry the device and the role of its sender. A secret in a message is blanked out in the copy, so it is missing in the repeat as well. Computers must run this version on both sides; an older leading one sends rows without a writer, and they are left out.

### Failure modes

If a row cannot be read, it is left out and the ones after it still count. If looking at one conversation fails, a line in the log says so and all others go on, as does the recovery behind it. If the record of where the conversation ran is cut off or shows no change, nothing is taken over. If the copy is empty, everything is as today.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, a message is taken over at most once on a machine and has one delivery left, held by tests in tests/unit/leaderTail.test.ts and tests/e2e/new-leader-unanswered-message.test.ts.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

This is about several computers. The leading one sends the copy, as before. Only the one that leads now looks into it, before each of its regular passes over open messages. Each row now carries who wrote it, about 82 bytes: measured on the 500 newest rows of a real long conversation, 336 thousand bytes before and 376 thousand after. One copy is cut at 256 KiB, before and after. The key of an entry is the one the message has when it comes from Telegram, so a computer has one entry for a message, however it learned of it.

### Team posture

There is no new permission.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the change about messages whose conversation moved, the live copy of the newest rows, the list of open messages, and open changes that touch the same function.
- **Found:** the live copy of the newest rows is sent every few seconds and received, but no code reads it. The change for moved conversations needs the note of the computer that fetched the message.
- **Differs:** that change covers a leading computer that is still there. This one covers the one that is gone, together with its note.

### Constitutional review

Four runs on this record on 25 December 2026, all completed. The first (five possible findings) changed the code: it asked what happens to an earlier message when a person writes two in a row. They now go together, as one delivery. The second and the third gave seven possible findings each. The fourth, on the present text, gave ten: seven that are answered below as before, and three new ones, which stand at the end.

- **Judgment Within Floors, one hour.** A floor on purpose. A request that is repeated hours later, on another computer, can do harm the person no longer expects ("yes, pay it"). What is older stands in the history that the new session reads, and the repeat says that earlier messages may be missing.
- **Judgment Within Floors, two people in one conversation.** True, and named as a limit. One delivery carries one sender, and a text of one person must never go in under the name of another.
- **Verify the State, Not Its Symbol (any line of the agent counts as an answer).** The rule that already holds for every open message. A short "I am looking into it" shows that a session has the message; giving it in again would do the work twice.
- **Accepted Intake Must Drain (one delivery).** The one delivery goes the way of every message: if the target computer cannot be reached, the queue for messages keeps it. If nobody reacts at all, the person is told and asked to send it again. Nothing ends in silence.
- **Never Silently Cut the Data a Decision Depends On (256 KiB).** The cut keeps the newest rows, and only those from the last hour matter here. Measured on real conversations: the busiest single hour holds 220 thousand bytes, less than the limit, and 500 rows never span less than 38 hours. An answer that is newer than a message is never cut before the message.
- **Nothing that mattered is silently lost.** The gap of the last seconds and of a computer without a copy is named as a limit. Nobody can detect it: the only one who knew the message is gone, and Telegram does not tell a program what it has already handed out. Before this change every such message was lost, not only these.
- **An Instar Agent Always Serves a Team.** The delivery carries the name and number of its own sender and goes through the same door as a new message, where the sender's rights are read again. A person turned away is not in the copy at all.
- **The Person Decides; the Agent Does the Rest (asking the person to send it again).** Only after the one delivery reached a session and nothing at all came back. A machine that goes on trying by itself after that is the loop that another rule forbids. Asking is what already happens with every open message.
- **Intelligence Infers, Keywords Only Guard (a stop in other words).** The fixed words only decide what the server had already carried out itself. A stop in other words is a message like any other: it is not dropped and not interpreted here. It goes in together with what the same person wrote before it, oldest first, each with its time, so the session that reads them sees the request and the stop after it, and judges the meaning.
- **Capacity Safety (several leaders one after the other).** There is an end. Each computer takes a message over once and never again, nothing older than an hour is taken over, and any line of the agent ends it for all. So there can never be more takeovers of one message than there are other computers.
- **Simplest Robust Route.** Three simpler ways were looked at. Asking Telegram again does not work: it hands a message out once. The recovery that exists needs the note of the computer that is gone. A second, shared list of open messages would be a new store that must be kept equal on all computers. The copy that is used here is already sent, and the list, the look for an answer and the delivery are the existing ones.

### Second-pass review

**Reviewer:** No Security Stalls, which did not write the change (note 7b0a8565)

Read at 72ccb230, 0595ee80, 6b59ca1a and 1f69a29c on 25 December 2026: pass at 1f69a29c, by reading. The reviewer ran no tests.

1. First reading: commands and stop words were taken for unanswered messages, although the server had carried them out. They are left out now, with a case each.
2. First reading: a fault in one conversation would have ended the whole recovery pass. Each conversation now has its own catch and a line in the log, with a case.
3. Second reading: since several messages travel together, a stop would have brought back the work it had stopped. A stop now ends what came before it, and what is written after it is taken over alone, with a case.
4. The ways in which a message can reach a session twice were found by the reviewer and stand in this record. Any line of the agent ends them. Not every repeat is marked; the record says when it is.
5. Fourth reading: a message that Telegram handed out again after it was taken over had two entries, each with its own runs, so it could have come up to four times while nobody answered. The entry now has the key of the message itself, with a case for both orders. This change adds at most one more delivery of a message; the ordinary recovery keeps its old limit of three runs for one entry.

After the reading, on 25 December, the change was moved to base fc71b2ff, which already holds the change it builds on. No conflict, every changed line the same.

### Framework generality

The change is framework-agnostic: it is about messages between computers and has no branch on claude-code, codex-cli or gemini-cli.
