# Side-Effects Review — Group: a lost leader is reported, and an unchanged folder is not forced to disk again

**Version / slug:** `group-lost-leader-is-reported`

**Change class:** correction — corrects: observed: on 2026-12-24 at 18:12 a power cut took down both machines that may lead, the others were running and saw it, and nobody was told — surface: the message in the lifeline topic

1. **Harm, one per member:** (1) On 24 December 2026 at 18:12 a power cut took down the main machine and its stand-in. The other machines kept running and saw within seconds that both were silent. Nobody was told, because every alarm about a silent machine is sent by the leading one. (2) On the same day the server of one agent stood still for 1.6 to 4.2 seconds in every five minutes, because the same unchanged folders of the shared conversation record were forced to disk 96 to 171 times.
2. **Smallest change:** a machine that does not read Telegram looks at the list of machines its own server already keeps, on a round that exists, and writes one message after five minutes without the leading machine and one more when somebody leads again; and a folder of the shared record is forced to disk when it is created or has changed, not at every call.
3. **Left out:** a takeover, which is a change of its own; repeated reminders; a report about a machine that is lost while the leader is there, which the leader reports today; and any change to what is stored in the record or when a machine may write. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Off unless switched on; one message, and one when it is over | group-lost-leader-is-reported.md | upgrades/side-effects/lost-leader-is-reported.eli16.md |
| A new folder is always forced; what is stored does not change | group-lost-leader-is-reported.md | upgrades/side-effects/lost-leader-is-reported.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both are small and independent. One test run serves them, and each can be undone alone.
- **What is run:** the own tests of the members, the newer tests that name their files, and the tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none. The report reads the list of machines, not the shared conversation record.
- **Which setting removes it?** The report has its own setting and is off. The folders need none; a revert does.

## Side-effects questions

1. **Over-block:** nothing is blocked. A folder that is not what it should be is still refused.
2. **Under-block:** the report says nothing before five minutes have passed, and nothing on an agent that has not switched it on.
3. **Level of abstraction:** the round of the message reader that exists, and the memory that the files of the same record already use.
4. **Signal vs authority:** the report is a message and takes no lead. See docs/signal-vs-authority.md.
5. **Interactions:** the alarms of the leading machine stay as they are.
6. **External surfaces:** with the setting on, one message in the lifeline topic when the leading machine is gone, and one when somebody leads again.
7. **Multi-machine posture:** the report exists for several machines, and only machines that do not lead may send it. The folders are machine-local by design: each machine forces its own disk.
8. **The reviewed list of loud notices:** the report is loud on purpose, because nobody answers the person at that moment. docs/notification-default-posture-baseline.json names it with its reason, and the test that holds the lines of the 15-second round names the one new line.
9. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

Neither change depends on the program that runs a session; there is no branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no timer, retry or job is added. The report uses an existing round and sends one message for a loss and one for its end.

## Tests

- Lost leader: without the repair 3 of the 8 cases of its test file fail, the three that expect a message; with it all 516 cases of 37 files pass, together with one other change of that evening. After the entry in the reviewed list of loud notices all 232 cases of the 23 files that read the message reader or that list pass.
- Folders: the new cases on the old source: 2 of 6 fail, as planned; with the change 322 of 322 cases in 41 files pass (three focused runs). Three large cases that run only when switched on were skipped and count as not run.

## 6b. Operator-surface quality

No screen or button changes. The two messages of the report name the machines, say what it means and that nothing has to be done.

## 6c. Delight the user

Whoever runs an agent on several machines learns that the leading one is gone, instead of wondering why nobody answers. The message says that nothing is lost.

No visible change: no rendered screen differs; the report is a message and is off until it is switched on.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One message for a loss and one for its end, on a round that already runs.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** the alarms about a silent machine all belong to the leading one; the files of the shared record have kept the memory of what was forced for weeks.
- **Differs:** the report covers the leading machine itself, and the folders follow the rule of the files.

## Constitution check

Checked once for each change on 24 December 2026, every run completed. Lost leader: three possible points, all answered in the member's record. Folders: one advisory point, a change within the same tick of the disk's clock could be missed; a folder created here is always forced without a look at the times, so nothing new is lost by it.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A machine that only watches reports a lost leader

- **Harm removed.** On 24 December 2026 at 18:12 a power cut took down the main machine and its stand-in. The other machines kept running and saw within seconds that both were silent. Nobody was told: every alarm about a silent machine is sent by the leading one.
- **Smallest change.** A machine that does not read Telegram looks at the list of machines its own server already keeps, on the 15-second round its message reader already has. After five minutes without the leading machine it writes one message, and one more when somebody leads again.
- **Left out on purpose.** A takeover (a change of its own), repeated reminders, and a report about a machine that is lost while the leader is there: the leader reports that today.

### Over-block and under-block

If only the line between this machine and the leader is cut, the message comes although the leader works. It says which machine got no answer, and the closing message follows by itself. A machine that was already silent when this message reader started is not named. If the message reader itself is started again during an outage, the count of five minutes starts again and the message can come a second time.

### Failure modes

If its own server does not answer, nothing is claimed. If Telegram does not answer, nothing is sent and the next round tries again. If Telegram answers and then refuses the message, that is written to the log and the message is not repeated.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, two messages for one outage at most, held by tests in tests/unit/survivorReport.test.ts.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

The switch is set for each machine on its own and is meant for one reserve machine that has the Telegram connection. Two machines with the switch would both report.

### Team posture

There is no new permission.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the alarms about silent machines and the notices of the message reader.
- **Found:** the alarms for a silent machine run in the server of the leading machine. The message reader already sends notices of its own, for example when its server is held.
- **Differs:** none of them is sent while the leading machine itself is gone. The new notice is loud on purpose, because the agent cannot answer anybody then, and it is entered as such in the reviewed list docs/notification-default-posture-baseline.json.

### Constitutional review

One run on this record on 24 December 2026, completed, three possible findings.

- **Ownership-Gated Side Effects.** The report belongs to no conversation; it goes to the topic of the message reader. It is sent exactly when the owner of that duty, the leading machine, is gone. It is meant to be switched on for one machine; two would give two true messages.
- **No Unbounded Loops.** The round exists today and stays. One attempt runs at a time and ends after 15 seconds; it is one small question to Telegram, and it stops when a leader is back. The message reader asks Telegram far more often than that when it reads.
- **Judgment Within Floors.** Five minutes is longer than a planned restart of the main machine, which took 57 seconds that evening, and than the start after a loss of power would normally take. No reminder: a person who knows it does not need to hear it again, and the end is reported.

### Second-pass review

**Reviewer:** Ladder Operations, which did not write the change (note 5da13df2)

**Verdict:** Operations, code read 24 Dec, PASS. By reading; the reviewer ran no test and names the test figures as the author's.

**simplestRobustRoute:** the round that already runs in the message reader; no second program that watches.

1. The class of the message is right: nobody answers the person, which is exactly what `agent-cannot-operate` is for.
2. A failed send is swallowed by the sending path, so there is no flood; two messages for one outage at the most.
3. Condition: switch it on for ONE machine only. That is written in the papers.
4. Repair after the joined run of the group S798 on 24 December, named by Operations (note 0746fb55): the message is loud on purpose, so it is entered with its reason in the reviewed list of loud notices, and the test that holds the lines of the 15-second round names the one new line. The source is unchanged.

### Framework generality

The change is framework-agnostic: it runs in the message reader, not in a session of claude-code, codex-cli, gemini-cli or another one.

## Member: A folder that did not change is not forced to disk again

On 24 December the server of one agent stood still for 1.6 to 4.2 seconds in every five minutes because the same unchanged folders were forced to disk 96 to 171 times.
A folder of the shared conversation record is now forced to disk when it is created or has changed, not at every call.
Left out: the files in those folders, which have this rule already, and any change to what is stored or when a machine may write.

### Summary of the change

Tier 1. `ensureGraphLocalDirectory` in `src/core/GraphLocalFiles.ts` walks down to a folder, creates what is missing and forced the parent of every level to disk at every call. It now calls `flushDescriptorOnce` from `src/core/GraphDurableFileMemo.ts`, which the files of the same record use already. A folder created in this call is always forced.

### Decision-point inventory

One: force the parent to disk or not. It is forced when this call created a folder in it, when this process has not forced it before, or when its identity, size or times differ from the last time.

### 1. Over-block

Nothing is refused that was not refused before. The checks for links, for a path outside the state folder and for something that is not a folder run at every call as before.

### 1b. Simplest robust route

The memory exists and is tested; this is the one place that did not use it. A timer or a second list was not needed.

### 2. Under-block

If another program puts something into a parent folder within the same tick of the disk's clock in which this process forced it, the change could be missed. A folder created by this call does not depend on the clock. Whoever writes a file there forces that file and its own folder itself.

### 3. Level-of-abstraction fit

The rule stays in the module that has it; the function only asks it.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md nothing here blocks, allows or judges an act.

### 4b. Judgment-point check

No model judges here.

### 5. Interactions

All stores of the shared record that create their folder through this function get it. They force their own files as before. An error while forcing is still thrown to the caller, and the next call tries again.

### 6. External surfaces

None. No route, setting or message changes.

### 6b. Operator-surface quality

Not applicable; there is no surface.

### 6c. Delight the user

A server that stands still less answers sooner.

### 7. Multi-machine posture

Each machine forces its own folders. What the machines send each other is the same.

### 8. Rollback cost

A revert. Nothing is stored; the memory lives in the running server only.

### Self-action

None.

### Related work

The memory for files was made for the same reason. The record of calls that hold the server named this function on 24 December.

### Seen before

The same kind of repeated write was removed for the files; no open change touches the folders.

### Class-Closure Declaration

unbounded-self-action: not applicable, no loop, timer or retry.

### Tests

Unit, on real folders: a new folder; 20 calls without a change; a folder that was there before the process; a new entry in one parent; a folder removed and made again; a failed write that is tried again. No integration or e2e case is added, because no route or start-up path changes; the existing ones of the shared record run in the focused list.

### Constitution check

One run at 18:49 Pacific on 24 December on the side-effects record and the patch, by the session for constitutional alignment, 112 standards, one advisory finding, answered here.

- **"Verify the State, Not Its Symbol":** the memory compares a folder's identity, size and times, so a change within the same tick of the disk's clock could be missed. That is so, and nothing is lost by it. What this function has to make safe is the folder it creates itself, and that one is always forced, without a look at the times. A file or folder that someone else puts there is forced by the one who writes it, as before. The time is therefore only used to leave out a repeated write, never as proof that something new is safe. The files of the same record follow the same rule.

### Second-pass review

**Reviewer:** Echo's session for operations, not the author, 18:46 on 24 December. It passed the code. Asked whether a caller relied on the forced write of a parent that another step had changed, it answered that such a caller still gets it, because a new entry changes the folder's time stamp. Echo's session for throughput read it a second time and saw no point against it. Both named older tests that count or break forced writes; all of them are in the focused list.
