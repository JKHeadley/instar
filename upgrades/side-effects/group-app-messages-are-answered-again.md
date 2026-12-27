# Side-Effects Review — Group: app messages are answered again, receipts are read and one notice is clear

**Version / slug:** `group-app-messages-are-answered-again`

**Change class:** correction — corrects: observed: on 27 December 2026 a computer was still on the app reply script of 6 November, because no update recognised it as its own and each one only laid a second file beside it; read in the code on 26 December 2026, the notice about a frozen second session offered a release by message although the release route requires a dashboard PIN; on 26 December 2026, read in the shipped code and shown by a failing test, an agent dropped the receipt of another agent as unreadable once it held the keys of that agent in memory; on 27 December 2026 at 02:18 a full test run of a change was red although that change had no part in it — surface: conversations for messages from the app on such a computer and the notice about a frozen second session and receipts between agents and three test files

1. **Harm, one per member:** (1) An update replaces the script with which the agent answers app messages only if it knows the installed copy. The version delivered between 6 and 18 November 2026 was missing in that list. Two computers of one agent were found with it on 27 December 2026. While the installed script is not the current one, the server starts no session for an app message. (2) When a conversation moves to another computer, an old second session can stay behind and freeze. The notice named it by an internal session name and an internal machine number, and neither stands on the dashboard. There the frozen session and the working one have the same name and the same button, so a person could close the working one. The notice also offered to resume the frozen one on request, and a message cannot do that. Found by reading; nobody was seen harmed. (3) When your agent writes to another agent, that agent sends back a short plain receipt. If your agent holds the keys of the other one in memory, it expects encrypted messages and drops the plain receipt as unreadable. Its own message then counts as unconfirmed and is sent again, although it had arrived. (4) A full test run of a change was red although that change had no part in it. Seen once, on 27 December 2026 at 02:18; the run had to be repeated. The job of the test was due every minute, and the clock passed a full minute just while a case ran.
2. **Smallest change:** (1) One missing checksum in the list of delivered versions, and one optional parameter so that the existing check of delivered versions also reads the app script. (2) The notice names the conversation and both computers as the dashboard shows them. It says which session to close only when the two can surely be told apart, and otherwise only what happened. (3) The place that drops unreadable messages already lets one kind of plain message through. The simple receipt is now the second kind. It must be exactly a receipt, with a text and without any detailed part. (4) Three test files. The timer that starts such a job can no longer do so while a case runs, and one case lets the minute pass on purpose.
3. **Left out:** (1) The second file an earlier update laid beside the old script stays, and nothing reads it. No new check was written. (2) When a session freezes, how the notice is delivered, who may release a session and what the button does stay as they are. The agent does not close the frozen session by itself. (3) Detailed receipts are encrypted and go on as before. How a receipt finds its message is not changed by this repair. (4) Other test files with a job due every few minutes or hours. The same moment is much rarer there, and many of them check the starting itself.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A script that you changed yourself is still not overwritten | group-app-messages-are-answered-again.md | upgrades/side-effects/app-messages-are-answered-again.eli16.md |
| It never names a session to close when the names are not certain | group-app-messages-are-answered-again.md | upgrades/side-effects/app-messages-are-answered-again.eli16.md |
| Ordinary plain messages of an agent whose keys we hold are still dropped | group-app-messages-are-answered-again.md | upgrades/side-effects/app-messages-are-answered-again.eli16.md |
| No product code changes | group-app-messages-are-answered-again.md | upgrades/side-effects/app-messages-are-answered-again.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use, in a test run or in the code, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A script that somebody changed by hand is still kept, with the current one beside it. That is wanted. When the name of the conversation or of one of the two machines is not known, the notice says what happened and names no session to close. A detailed or malformed receipt in plain text is still dropped, as before. A case in the first of the three test files that wanted to see a real start by the timer would not see one. None does so today.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The script is replaced at an update and at the start of the server, as for every other known version, and the old file is kept as a copy. The notice reads the names the dashboard shows. It changes nothing about when a session is frozen. The receipt takes the way it takes today when the keys are not in memory.
6. **External surfaces:** An affected agent starts sessions for app messages again; Other words in one notice to the owner; Another agent sees fewer repeats of messages it already has.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

Every part works the same for each program that runs in a session (claude-code, codex-cli, gemini-cli): the parts that change belong to the server.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The script of November: without the change, with the new case, 3 of 4 cases of the changed test file pass and exactly the one planned case fails; with it, joined with main, 17 unit and 8 integration cases of 4 files pass.
- The notice: without the repair, with the new tests, 21 of 29 cases of the test file pass and exactly eight fail; with it, joined with main, all 21684 cases of the 338 named files pass (20669 unit, 530 integration, 485 end to end). Three more are switched off in main itself.
- The receipt: without the repair, with the new tests, 25 of 29 cases of the two test files pass and exactly four fail; with it, joined with main, all 1087 cases of the 93 named files pass (766 unit, 171 integration, 150 end to end). Four more are switched off in main itself.
- The three test files: joined with main, 255 cases of 12 test files pass, none skipped (203 unit, 50 integration, 2 end to end). Without the protection exactly one case fails, the one that failed in the full run, with the same message.

## 6b. Operator-surface quality

One notice has new words. No button or page is new.

## 6c. Delight the user

Messages from the app get an answer again. Other agents are not written to twice. The notice about a frozen session tells the owner something that works.

One notice reads differently; no page is drawn differently.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A receipt that is read ends the repeats of its message, so there are fewer of them.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 or 27 December 2026, every run completed; every point is answered in the member's record: three possible points for the script of November, none changes the program, four possible points for the notice, all answered in the record, one possible point for the receipt, answered in the record, one possible point for the three test files, which had two completed runs, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: An update replaces the app reply script of November again

- **Harm and count:** Two computers of one agent were found with it on 27 December 2026. Every agent whose app reply script came from an update between 6 and 18 November 2026 is in the same state until this change. While the installed script is not the current one, the server starts no session for an app message.
- **Smallest change:** One missing checksum in the list, and one optional parameter so that the existing check of shipped versions also reads the app script.
- **Left out on purpose:** The second file an earlier update laid beside the old script stays; nothing reads it. No new check was written.

### Summary of the change

`PRIOR_SHIPPED_APP_RELAY_SHA256` in `src/core/AppReplyRelayInstaller.ts` gets the checksum of the version shipped with commit 33628f375370 and replaced by e8cbd62574b4. `lintSlackTemplateShaHistory` in `scripts/lint-template-sha-history.ts` takes the path of the script as a second, optional parameter; without it, it does what it did. The existing test file uses it for the app script.

### Decision-point inventory

One existing decision, whether an installed script may be replaced. It says yes for one more exact file and no for none more.

### 1. Over-block

None. Nothing is refused that was allowed.

### 2. Under-block

A script that somebody changed by hand is still kept, with the current one beside it. That is wanted.

### 3. Level-of-abstraction fit

The list is the one place where this is decided. All four reply scripts were compared with their lists over the whole history: this was the only gap.

### Framework generality

The script is the same for every program that runs in a session.

### 4. Signal and authority

An exact checksum decides, no judgment. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment and no model call.

### 5. Interactions

The replacement happens at an update and at the start of the server, as for every other known version. The old file is kept as a copy with its checksum in the name.

### 6. External surfaces

An affected agent starts sessions for app messages again. No page, route, setting or text changes.

### 7. Multi-machine posture

Local to each computer by design: every computer replaces its own file at its own update. Nothing is sent.

### 8. Rollback cost

Revert the commit. A script that was already replaced stays the current one. No migration, no state repair.

### Constitution check

One run on 27 December 2026. Three possible points, all answered in the record; none changes the program.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The notice about a frozen second session says what the owner can do

- **Harm:** When a conversation moves to another computer, an old second session can stay behind and freeze. The notice named it by an internal session name and an internal machine number, and neither stands on the dashboard. There the frozen session and the working one have the same name and the same ×. A person could close the working one. The notice also offered to resume the frozen one on request, and a message cannot do that.
- **Smallest change:** Name the conversation and both computers as the dashboard shows them. Say which session to close only when the two can surely be told apart, and otherwise only what happened.
- **Left out on purpose:** When a session freezes, how the notice is delivered, who may release a session and what × does stay as they are. The agent does not close the frozen session by itself. That would need its own proof that nothing unsent is lost.

### Summary of the change

The person reads which session is frozen and decides whether to close it.

### Decision-point inventory

The notice does not ask for a reply, because a reply cannot release or close a session. A frozen session can still count toward the limit of sessions; that is the reason to close it.

### 1. Over-block

The notice can leave out the instruction although a person could tell the two apart in another way.

### 2. Under-block

A computer that is renamed between the notice and the look at the dashboard carries its new name there. The dashboard may also have lost sight of the other computer; then the mark named in the notice is missing and nothing fits it.

### 3. Level-of-abstraction fit

Simplest sound route: The reaper already knows who owns the conversation. It gets the shown name of its own computer from the server, for this text only.

### Framework generality

The person must be able to tell the frozen session from the working one before closing anything.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The other notices about second sessions are unchanged. No session is closed or released by this change.

### 6. External surfaces

One notice: a title, a short text and a longer one. No new page and no new button.

### 7. Multi-machine posture

The working session and the frozen one are on different computers. Each name comes from the local list of computers; no other computer is asked.

### 8. Rollback cost

Reverting brings the old text back. No stored state changes.

### Conclusion

One existing notice becomes something a person can act on safely. At the next real notice, compare the name and both marks with the dashboard, without closing a session.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The notice ends with the session to close, or with nothing to do. The person decides.

### Evidence pointers

tests/integration/standdown-producer-wiring.test.ts. At the next real notice, compare the name and both marks with the dashboard, without closing a session.

### Seen before

- **Searched:** how the dashboard names and marks its sessions, both ways its × closes one, the release check and the record of the frozen session.
- **Found:** every session stands there under the name of its conversation, marked with its computer. × works for sessions on the owner's other computers too, and it closes exactly that session.
- **Changed:** the three texts of the notice, and the reaper now gets the shown name of its own computer.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Are stored names enough to say which session to close?** The names come from the same local list the dashboard uses. The working session must have been seen alive at the very look that raises the notice; if not, there is no instruction. A computer renamed later carries a mark that fits no name in the notice, so nothing points to the wrong session. The dashboard asks once more before it closes one.
- **Is there no way forward when the two cannot be told apart?** The notice then says what happened and stays on the list of open points. An instruction that may lead to the working session would do harm, and this change removes exactly that.
- **Was it seen on the real dashboard?** No, and the record says so. The code that names, marks and closes a session was read, by the author and by One Decision Card. Freezing or closing a real session only to see the notice would disturb real work.
- **Is the later look at a real notice only a wish?** No. It is entered in the list of looks owed after an installation, with an owner.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the code. One Decision Card read every word of the notice. Codex Builder Two wrote a first version; Claude Builder Three wrote this one after a second reading found that its names stand on no dashboard.

**Verdict:** PASS on the code and yes on the words, on 26 December 2026, by reading. The proof is in the runs named in this record.

1. Which session to close is said only when the name of the conversation and both names of the computers are known and different, the working session was seen at the same look, and the session is not a job.
2. If the list of computers is not ready yet, that is caught and the short text goes out.
3. The names pass the same check as on the dashboard, so no internal number can appear in their place.
4. Every session on the dashboard carries the name of its computer, and the × of a session on another computer closes that one.
5. The offer to release the session by message is gone. A message could never do that.

Tier 1. Runtime file: src/monitoring/SessionReaper.ts, src/commands/server.ts. Test file: tests/integration/standdown-producer-wiring.test.ts.

- **Harm removed.** When a conversation moves to another computer, an old second session can stay behind and freeze. The notice named it by an internal session name and an internal machine number, and neither stands on the dashboard. There the frozen session and the working one have the same name and the same ×. A person could close the working one. The notice also offered to resume the frozen one on request, and a message cannot do that.
- **Smallest change.** Name the conversation and both computers as the dashboard shows them. Say which session to close only when the two can surely be told apart, and otherwise only what happened.
- **Left out on purpose.** When a session freezes, how the notice is delivered, who may release a session and what × does stay as they are. The agent does not close the frozen session by itself. That would need its own proof that nothing unsent is lost.
- **Over-block and under-block.** The dashboard still asks for confirmation before it closes a session, and it closes only the one chosen.
- **Failure.** Where a name is missing, or the working session was not seen at the last look, the notice gives no instruction. Then the reader is told less, which is better than being led to the wrong session.
- **Does the server wait?** Nothing new waits. The same check raises the same single notice.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The working session and the frozen one are on different computers. Each name comes from the local list of computers; no other computer is asked.
- **External surfaces.** One notice: a title, a short text and a longer one. No new page and no new button.
- **Rollback.** Reverting brings the old text back. No stored state changes.
- LIVE: on with the installation

### Seen before

- **Searched:** how the dashboard names and marks its sessions, both ways its × closes one, the release check and the record of the frozen session.
- **Found:** every session stands there under the name of its conversation, marked with its computer. × works for sessions on the owner's other computers too, and it closes exactly that session.
- **Changed:** the three texts of the notice, and the reaper now gets the shown name of its own computer.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Are stored names enough to say which session to close?** The names come from the same local list the dashboard uses. The working session must have been seen alive at the very look that raises the notice; if not, there is no instruction. A computer renamed later carries a mark that fits no name in the notice, so nothing points to the wrong session. The dashboard asks once more before it closes one.
- **Is there no way forward when the two cannot be told apart?** The notice then says what happened and stays on the list of open points. An instruction that may lead to the working session would do harm, and this change removes exactly that.
- **Was it seen on the real dashboard?** No, and the record says so. The code that names, marks and closes a session was read, by the author and by One Decision Card. Freezing or closing a real session only to see the notice would disturb real work.
- **Is the later look at a real notice only a wish?** No. It is entered in the list of looks owed after an installation, with an owner.

### Framework generality

The person must be able to tell the frozen session from the working one before closing anything.

## Member: A receipt is read even when we hold the keys of its sender

- **Harm:** When your agent writes to another agent, that agent sends back a short plain receipt. If your agent holds the keys of the other one in memory, it expects encrypted messages and drops the plain receipt as unreadable. Its own message then counts as unconfirmed and is sent again, although it had arrived.
- **Smallest change:** The place that drops unreadable messages already lets one kind of plain message through. The simple receipt is now the second kind. It must be exactly a receipt, with a text and without any detailed part.
- **Left out on purpose:** Detailed receipts are encrypted and go on as before. Ordinary plain messages of an agent whose keys we hold are still dropped. How a receipt is matched to its message is not changed by this repair. That is a change of its own.

### Summary of the change

Your agent learns that its message arrived and does not send it again.

### Decision-point inventory

The kind stands in the plain message itself, and the relay checks that the sender is the agent it names. Nothing is concluded from the failed decryption.

### 1. Over-block

None. No message is refused by this change.

### 2. Under-block

How a receipt is matched to its message is not changed by this repair. That is a change of its own.

### 3. Level-of-abstraction fit

Simplest sound route: The exception stands beside the one that exists for the start of a pairing, in the only place that knows that the keys are held.

### Framework generality

Receipts are handled by the server, the same for every framework an agent runs on.

### 4. Signal and authority

No authority changes. A receipt confirms an arrival and nothing else. It starts no session, makes no entry in the inbox and changes no rights. As with every plain message today, the profile of the sender counts one more message. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The receipt takes the way that receipts take today when the keys are not in memory. The rule that refuses plain messages after encryption already leaves receipts out.

### 6. External surfaces

None for people. The receipt between two agents.

### 7. Multi-machine posture

The machine that is connected to the relay reads the receipt and marks its own message. Nothing is asked of another machine.

### 8. Rollback cost

Reverting drops these receipts again. Nothing stored changes.

### Conclusion

A simple receipt is read, whether or not the keys of its sender are in memory. After an installation, a message between two agents of our own must be confirmed at its sender also when the sender holds the keys of the other agent in memory.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The receipt ends its message at the sender, as it was built to do.

### Evidence pointers

tests/unit/ThreadlineClient-pinned-credential.test.ts, tests/e2e/threadline/ack-never-acked-alive.test.ts. After an installation, a message between two agents of our own must be confirmed at its sender also when the sender holds the keys of the other agent in memory.

### Seen before

- **Searched:** how a receipt is sent, all three ways in which it is received (keys in memory, identity key only, no key), the gate behind them, and how a receipt finds its message.
- **Found:** without the keys in memory the plain receipt was always accepted. The rule against plain messages after encryption leaves receipts out on purpose.
- **Tried first:** encrypting the receipt. The full test run refused it: the gate of the receiver drops an encrypted simple receipt, and older agents would have lost receipts that arrive today.
- **Changed:** only the receiving side.

### Constitution check

One completed run, 113 standards, one possible point.

- The check asked what a receipt proves. This repair does not change that; the point is answered in our own record.

### Second-pass review

**Reviewer:** Ladder Operations for the code; Identity and Security Levels for what may be read as plain text. Neither wrote the code. Both chose this way before it was built.

**Verdict:** PASS from both on 26 December 2026, by reading the whole difference and then the small repair. The proof is in the runs named in this record.

1. The first version encrypted the receipt. Its full run failed: the receiver opened the receipt, and then its gate dropped it. Both readers had passed that version, because its unit cases ended before the gate. It was withdrawn.
2. This version changes only the receiver. It works with agents of every version.
3. The exception is narrow: exactly the kind "ack", a text, and no detailed part. A malformed detailed part does not turn into a simple receipt.
4. The cases over the real relay go through the gate and use the real record of sent messages.
5. How a receipt is matched to its message is not changed by this repair. That is a change of its own.
6. Identity asked for two repairs on the second version: each case over the relay installs the keys itself and restores the memory, and a kind that is a number no longer throws an error in the check beside this one. Both are in, the second with a case.

Tier 1. Runtime file: src/threadline/client/ThreadlineClient.ts, src/threadline/autoAck.ts. Test file: tests/unit/ThreadlineClient-pinned-credential.test.ts, tests/e2e/threadline/ack-never-acked-alive.test.ts.

- **Harm removed.** When your agent writes to another agent, that agent sends back a short plain receipt. If your agent holds the keys of the other one in memory, it expects encrypted messages and drops the plain receipt as unreadable. Its own message then counts as unconfirmed and is sent again, although it had arrived.
- **Smallest change.** The place that drops unreadable messages already lets one kind of plain message through. The simple receipt is now the second kind. It must be exactly a receipt, with a text and without any detailed part.
- **Left out on purpose.** Detailed receipts are encrypted and go on as before. Ordinary plain messages of an agent whose keys we hold are still dropped. How a receipt is matched to its message is not changed by this repair. That is a change of its own.
- **Over-block and under-block.** Nothing is blocked.
- **Failure.** If the plain text cannot be read as exactly a receipt, it is dropped and reported as unreadable, as before.
- **Does the server wait?** No.
- **Layer and authority.** No authority changes. A receipt confirms an arrival and nothing else. It starts no session, makes no entry in the inbox and changes no rights. As with every plain message today, the profile of the sender counts one more message. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that is connected to the relay reads the receipt and marks its own message. Nothing is asked of another machine.
- **External surfaces.** None for people. The receipt between two agents.
- **Rollback.** Reverting drops these receipts again. Nothing stored changes.
- LIVE: on with the installation

### Seen before

- **Searched:** how a receipt is sent, all three ways in which it is received (keys in memory, identity key only, no key), the gate behind them, and how a receipt finds its message.
- **Found:** without the keys in memory the plain receipt was always accepted. The rule against plain messages after encryption leaves receipts out on purpose.
- **Tried first:** encrypting the receipt. The full test run refused it: the gate of the receiver drops an encrypted simple receipt, and older agents would have lost receipts that arrive today.
- **Changed:** only the receiving side.

### Constitution check

One completed run, 113 standards, one possible point.

- The check asked what a receipt proves. This repair does not change that; the point is answered in our own record.

### Framework generality

Receipts are handled by the server, the same for every framework an agent runs on.

## Member: A full minute inside a test no longer starts the test its own job

### Three questions

1. **Harm removed, and how often:** a full test run of a change was red although that change had no part in it. Seen once, on 27 December 2026 at 02:18; the run has to be repeated. An earlier test of the same kind was repaired in #4618.
2. **Smallest change:** three test files. The jobs in them are due every minute, and the timer that starts them can no longer do so while a case runs.
3. **Left out on purpose:** the other test files that start a scheduler with a job due every few minutes or hours. The same moment is much rarer there, and many of them check the starting itself.

### What is known and what is inferred

- Known: with the real scheduler, the stored reminder was there until 02:21:00.000. At 02:21:00.020 the job had started and the reminder was gone. With the timer's start switched off it stayed.
- Known: the job in the red case is due every minute, and starting a job clears its stored reminder.
- Known: two of the three files were never red in our record. They are repaired because they have the same weak point; no red proof exists for them.
- Inferred: that a full minute fell into the case on the M5. The run keeps no start time for a single case.

### What changes

- `tests/unit/job-continuity-alert.test.ts`: the timer's start of a job is replaced for the whole file. One case now makes the full minute pass on purpose.
- `tests/unit/promotion-catch-up.test.ts`: the timers are paused right after the scheduler starts.
- `tests/unit/job-scheduler-standby-startup.test.ts`: the job of the first case is due in January; the case starts it itself.

### 1. Over-block

None.

### 2. Under-block

A case in the first file that wanted to check a real start by the timer would not see one. None does so today.

### 3. Level-of-abstraction fit

In the test files themselves. The scheduler is not changed.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

None: each case builds its own scheduler.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a case fails only when the program is at fault. The wider way, a fake clock for every test with a scheduler, is out: many of them check the starting itself. Failure prevented: a red run for a change that is not the cause. Guard: the red case now lets the full minute pass every time.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** all test files that build a real scheduler, for jobs due more often than once a day; the record of test runs since 30 November
- **Found:** four files with a job due every minute, three of them on the real clock; one failure, on 27 December
- **Differs:** #4618 gave the jobs of one other test a date in January; one of the three files gets the same.

### Constitution check

one run on this text, completed (113 standards, 27 December 2026): one possible point, Zero-Failure. An earlier run, before one word of the change was corrected, had raised the same fact under another rule. At midnight on 1 January the job of the standby case is due for a moment. That is right, and it stays: the case takes a few milliseconds and could meet that moment once a year at most, where it could meet it every minute before.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), 27 December 2026: CODE PASS, carried to the final text. The three test files were read whole; nothing in the product changes. No case in the first file looks at a real start, and the forced full minute makes the red certain. The scheduler asks a timer for its next time, so pausing the timer is right and stopping it was not; the end of each case still stops the timers.
