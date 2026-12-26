# Side-Effects Review — Group: a hanging download starts again, a half-finished copy is removed, and two regular looks cost the server less

**Version / slug:** `group-download-spare-copy-fewer-looks`

**Change class:** correction — corrects: observed: two unit jobs on main were cut off after a download hung for half an hour; on 26 December 2026 two passes that ran out of time each left a half-finished copy that no later pass removed, because its entry in the record had been cleared although the folder was still there; on 26 December 2026 the record of standstills showed the reading of single messages with about 2.5 percent of the server’s standstill over 2.75 hours, and the retry pass repeats such a read every 15 seconds without a new answer; on 26 December 2026 the record of standstills showed the usage scan preparing and asking one small question per transcript file on the main thread, in every round — surface: .github/workflows/ci.yml and the clean-up after a copy pass that stopped, and the order in which such a folder is removed and the read check of the retry pass and the one statement of the comparison step in the usage scan

1. **Harm, one per member:** (1) Two unit jobs of our runs on main were cut off at their 60-minute limit because the download of the repository hung for 27.5 and 30.9 minutes, both on 26 December 2026. That is 2 of 2,035 downloads of the full history since 19 December; normal is 46 seconds. (2) Each machine keeps a spare copy of the version it is running. If making it takes longer than ten minutes, the pass stops, removes nothing and yet clears the entry that says the folder is its own. The next pass keeps the folder for good. Each one can hold up to a whole installation, about 0.7 GB. Seen twice on 26 December 2026. (3) Every 15 seconds the retry pass reads each delivered message older than five minutes again and looks into the session record of its receiver. When that record cannot tell whether the message was read, the same two reads come again 15 seconds later, until the time of the message is over. (4) The usage scan compares every transcript file with its last checkpoint. For each file it prepared the same database question from the start again, on the main thread of the server, although almost no file has changed. While the server works on it, it answers nobody. Seen in the record of standstills on 26 December 2026.
2. **Smallest change:** (1) Two git settings on three of the four checkouts in ci.yml that fetch the full history, and one case that checks them. (2) The entry is cleared only when the folder is really gone, and the mark of ownership is deleted last. (3) When the record cannot tell, that message is asked about again after one minute. (4) The question is prepared once for the list and then asked for each file.
3. **Left out:** (1) The fourth checkout, in the job standards-coverage: its own guard fixes every key of that step. Also a smaller download, the checkouts of only the newest state, and the other workflows. (2) When a copy is made, how long a pass may take, how often it is tried, and every test that decides whether a folder is ours. Folders nobody recorded stay untouched as before. (3) When a message expires, the end for a missing acknowledgement, the retries of queued messages, a clear answer "not read", and the first look after five minutes or after a restart. (4) Which files count as changed, their order, what is written, and the synchronous form of the scan.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Three checkouts give up on a transfer that is too slow and start again | group-download-spare-copy-fewer-looks.md | upgrades/side-effects/download-spare-copy-fewer-looks.eli16.md |
| The entry of an unfinished folder is cleared only when the folder is gone | group-download-spare-copy-fewer-looks.md | upgrades/side-effects/download-spare-copy-fewer-looks.eli16.md |
| After "cannot tell" one minute passes until the next look | group-download-spare-copy-fewer-looks.md | upgrades/side-effects/download-spare-copy-fewer-looks.eli16.md |
| One prepared question for the whole list of transcript files | group-download-spare-copy-fewer-looks.md | upgrades/side-effects/download-spare-copy-fewer-looks.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use or in the code, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A slow but healthy download that gets less than 1 MB a second for a whole minute is started again; the checkout step repeats it up to three times. A leftover copy that cannot be removed holds back new spare copies until it can, as before; the version in use is not affected. For messages nothing is blocked. In the usage scan nothing is blocked.
2. **Under-block:** A download that stays just above 1 MB a second is not ended. A leftover folder whose mark or identity differs is still kept and named, as before. A proof of reading that appears between two looks is seen up to 45 seconds later than before. Each file still costs the usage scan one question; only its preparation is saved.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member may change or delete anything it could not change or delete before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The checkout step passes the two settings on to git and keeps its own repeats; the time limits of the jobs stay. The next copy pass looks at the record before anything else, so the leftover goes even when no new copy is due. An acknowledgement by the receiver still counts at once, and a message whose time runs out still ends in the next round. A usage ledger that closes while it lists ends without an error, as before.
6. **External surfaces:** none for the download: only the test jobs on GitHub; none for the spare copy: its status is read as before; none for messages: they arrive as before; none for the usage scan: the numbers stay the same.
7. **Multi-machine posture:** as in the members' records: each machine keeps and cleans its own spare copy and looks after the messages in its own store and scans its own session files; the test jobs run at the code host.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The spare copy and the read check of messages belong to the server and are the same for every framework. The usage scan reads the session files of every framework it knew before. The test jobs on GitHub do not depend on one.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The hanging download: without the change exactly the one planned case fails. With it 201 of 201 cases pass on the Mac mini on 26 December, none skipped.
- The half-finished copy: without the change exactly the two planned cases of 80 fail. With it, joined with the main branch of 26 December, 128 unit, 10 integration and 3 end-to-end cases pass, none skipped.
- The unproven message: without the change exactly one of 39 cases fails. With it, joined with the main branch of 26 December, 262 unit, 140 integration and 110 end-to-end cases pass; 1 more is switched off in the main branch itself.
- The usage scan: without the change exactly one of 16 cases fails. With it, joined with the main branch of 26 December, 542 unit, 79 integration and 8 end-to-end cases pass, none skipped.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. A download that is too slow is ended, and the repeats the download step already has start it again, three tries at most. A stuck removal is tried once per copy pass. The looks at messages become fewer.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the hanging download, two points, both answered in the record, one run for the half-finished copy, three points, all answered in the record, one run for the unproven message, three points, all answered in the record, one run for the usage scan, no point.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A download that hangs no longer uses up the whole test job

### Three questions

1. **Harm removed, and how often:** two unit jobs of our runs on main were cut off at their 60-minute limit because the download of the repository hung for 27.5 and 30.9 minutes, both on 26 December 2026. That is 2 of 2,035 downloads of the full history since 19 December; normal is 46 seconds, and 99 of 100 finish within 64 seconds.
2. **Smallest change:** two git settings on three of the four checkouts in ci.yml that fetch the full history. One new case checks that each has them, except the fourth.
3. **Left out on purpose:** the fourth checkout with the full history, in the job for the coverage of our standards: its own guard fixes every key of that step, and loosening a guard for a job that has not hung is not worth it. Also a smaller download, the checkouts that fetch only the newest state, and the other workflows.

### What is known and what is inferred

- Known: the job standards-coverage is not covered; for a download that hangs there, it has only its 15-minute limit.
- Known: the logs show only silence while the two downloads hung, so they do not say whether the transfer stood still or was very slow. The limit covers both: git ended a stopped and a slow transfer in a trial with a server on the same machine.
- Known: the checkout step tries a failed download up to three times. If all three are too slow, the job fails after a few minutes instead of an hour.
- Known: a download that is good but gets less than 1 MB a second for a whole minute is started again, also when the server is still preparing it. Of the 2,035 downloads, 2,016 took up to 64 seconds, 16 between 64 and 114 seconds, one 363 seconds, and two hung. Only the one of 363 seconds could have been a good one that the limit ends; the repeat covers it.

### What changes

- `.github/workflows/ci.yml`: the checkouts with `fetch-depth: 0` in the jobs lint, unit and e2e get `GIT_HTTP_LOW_SPEED_LIMIT: '1000000'` and `GIT_HTTP_LOW_SPEED_TIME: '60'`.
- `tests/unit/ci-workflow-timeouts.test.ts`: a new case names every full-history checkout without the two settings; the job standards-coverage is left out by name, with the reason.

### 1. Over-block

A slow but healthy download can be started again; see Known.

### 2. Under-block

A download that stays just above 1 MB a second is not ended; the whole history would then take about 16 minutes.

### 3. Level-of-abstraction fit

In the step that downloads; git itself measures the speed.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None: a speed is compared with a limit.

### 5. Interactions

The checkout step passes the settings on to git and has its own repeats. The time limits of the jobs stay as they are.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
The checkout step repeats a failed download by itself, at most three times; that is its own rule and is not changed.

### Simplest robust route
simplestRobustRoute: Required outcome: a download that hangs costs minutes, not the whole job. The wider way, a smaller download, is out: the tests need the history, and the size did not cause the hang, since the other jobs of the same runs took about a minute. Failure prevented: a job cut off before its tests are through. Guard: the new case.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: the jobs run on the code host.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the checkout times of all runs of this workflow on main since 19 December, the logs of both hung jobs, the source of the checkout step, the history of the workflow file
- **Found:** two hung downloads and no earlier setting of this kind
- **Differs:** earlier changes gave every job a time limit; this one ends the download itself, so that the job can still finish.

### Constitution check

26 December 2026, 14:36 PT, one run on the draft, completed, 113 standards, TWO POINTS. (1) Why just 1 MB a second for 60 seconds: a healthy download of 0.9 MB a second would be ended too. ANSWER: at that speed the history takes about 18 minutes, and a unit job that loses 18 of its 60 minutes is cut off anyway in most cases. In the measured week no good download took longer than 114 seconds, except one of 363 seconds, which the repeat covers. (2) The new case accepts any positive number, so also a useless one. ANSWER: right; the case is there to notice a checkout WITHOUT the settings, and a changed number is visible in the change that makes it. After the check one of the four checkouts was taken out again, because its own guard fixes the form of that step; nothing else changed.

### Second-pass review

**Reviewer:** Ladder Operations (non-author): CODE PASS on b69f4a86, 26 December 2026, read against the first head: one checkout without the settings, left out by name with its reason; right not to loosen the guard.

## Member: A half-finished copy is removed by the next pass

- **Harm:** each machine keeps a spare copy of the version it is running. If making the copy takes longer than ten minutes, the pass stops and wants to clean up. But the clean-up runs into the same used-up time and removes nothing, and yet it clears the entry that says "this folder is mine". The next pass finds a folder nobody recorded and keeps it for good, because it must not touch what is not its own. Each such folder can hold up to a whole installation, about 0.7 GB. Seen twice on 26 December 2026.
- **Smallest change:** the entry is cleared only when the folder is really gone. Otherwise it stays in the record, also over a restart, and the next pass removes the folder with fresh time. The mark of ownership is deleted last, so a removal that stops halfway can be continued.
- **Left out on purpose:** when a copy is made, how long a pass may take, how often it is tried, and every test that decides whether a folder is ours. Folders nobody recorded stay untouched as before.

### Summary of the change

In HeldInServiceCopy.ts the clean-up returns without touching the record when the removal did not go through, and removeOwnTemp deletes the marker last.

### Decision-point inventory

One: is the folder really gone? Only then is its entry cleared.

### 1. Over-block

A leftover that cannot be removed holds back new spare copies until it can. The version in use is not affected.

### 2. Under-block

A leftover whose marker or identity differs is still kept and named, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the module that makes these copies; it alone knows which folder is its own.

### Framework generality

It is about the spare copy each machine keeps of the version it is running, and what is left when making it is cut short.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The next pass looks at the record before anything else, so the leftover goes even when no new copy is due. The pass still holds the same lock as a restore.

### 6. External surfaces

None. The status of the spare copy is read as before.

### 7. Multi-machine posture

Each machine has its own copies and its own record, and cleans up only in its own folder.

### 8. Rollback cost

Reverting the commit brings the old clean-up back. The record keeps its form, so either version can read it.

### Conclusion

The change ends a leftover without a new right to delete anything. After the next pass that runs out of time, the record is read once: it names the folder, and the pass after it has removed the folder.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One entry, one folder: the entry ends with the folder.

### Evidence pointers

tests/unit/held-in-service-copy.test.ts. After the next pass that runs out of time, the record is read once: it names the folder, and the pass after it has removed the folder.

### Seen before

- **Tried by hand** on a made-up installation: with the old code two passes out of time left two folders and no entry; with the new code one folder with its entry, and none after the next pass.
- **Limit:** folders left behind by older versions stay, because nobody recorded them.
- **Limit:** if the removal itself fails every time, no new copy is started until it works. The pass says so as failed, with the reason. This was so before; now the entry also survives.
- **Left out:** an older finished copy that is being replaced is still removed in one go. If the process dies in the middle of that, its rest may be kept for good. This was never seen.
- **Left out:** why a copy sometimes needs more than ten minutes. That is a question of its own.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named 3 points; all are answered here.

- **Judgment Within Floors (the ten minutes):** the limit is not from this change and is not touched. It keeps a pass well inside the fifteen minutes after which the restore helper takes an old lock over. That passes sometimes need longer is named as left out.
- **Judgment Within Floors (one stuck folder holds back new copies):** also as before. The record has one place for an unfinished folder, and a second one would push the first out of it, which is the fault this change ends. The version in use needs no spare copy to run, and the pass says as failed what is stuck.
- **Capacity Safety — No Unbounded Self-Action:** a stuck removal is tried once per pass, and a pass comes after a start of the server or every six hours. It copies nothing while it is stuck, so the cost of a try stays small and does not grow.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** PASS on the code

- Read on 26 December 2026, on head b2793ceb, with the whole pass around the change. No finding that holds anything.
- The entry is written before anything is copied, so it is always there to be kept. The next pass looks at it before it asks whether a new copy is due.
- No new right to delete. When the lock was lost, the record is no longer rewritten either, which is better than before.
- Noted and left out: an older finished copy is still removed in one go; the record names it.

Tier 1. Runtime file: src/core/HeldInServiceCopy.ts. Test file: tests/unit/held-in-service-copy.test.ts.

- **Harm removed.** Each machine keeps a spare copy of the version it is running. If making the copy takes longer than ten minutes, the pass stops and wants to clean up. But the clean-up runs into the same used-up time and removes nothing, and yet it clears the entry that says "this folder is mine". The next pass finds a folder nobody recorded and keeps it for good, because it must not touch what is not its own. Each such folder can hold up to a whole installation, about 0.7 GB. Seen twice on 26 December 2026.
- **Smallest change.** The entry is cleared only when the folder is really gone. Otherwise it stays in the record, also over a restart, and the next pass removes the folder with fresh time. The mark of ownership is deleted last, so a removal that stops halfway can be continued.
- **Left out on purpose.** When a copy is made, how long a pass may take, how often it is tried, and every test that decides whether a folder is ours. Folders nobody recorded stay untouched as before.
- **Over-block and under-block.** Over-block and under-block: a folder that is not ours is never removed; one that is ours no longer escapes.
- **Failure.** If the record cannot be written, the entry from before the copy still stands there, because it is written before anything is copied.
- **Does the server wait?** No wait is added. The leftover folder goes with the next pass, which comes after the next start or within hours.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine has its own copies and its own record, and cleans up only in its own folder.
- **External surfaces.** None. The status of the spare copy is read as before.
- **Rollback.** Reverting the commit brings the old clean-up back. The record keeps its form, so either version can read it.

### Seen before

- **Tried by hand** on a made-up installation: with the old code two passes out of time left two folders and no entry; with the new code one folder with its entry, and none after the next pass.
- **Limit:** folders left behind by older versions stay, because nobody recorded them.
- **Limit:** if the removal itself fails every time, no new copy is started until it works. The pass says so as failed, with the reason. This was so before; now the entry also survives.
- **Left out:** an older finished copy that is being replaced is still removed in one go. If the process dies in the middle of that, its rest may be kept for good. This was never seen.
- **Left out:** why a copy sometimes needs more than ten minutes. That is a question of its own.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named 3 points; all are answered here.

- **Judgment Within Floors (the ten minutes):** the limit is not from this change and is not touched. It keeps a pass well inside the fifteen minutes after which the restore helper takes an old lock over. That passes sometimes need longer is named as left out.
- **Judgment Within Floors (one stuck folder holds back new copies):** also as before. The record has one place for an unfinished folder, and a second one would push the first out of it, which is the fault this change ends. The version in use needs no spare copy to run, and the pass says as failed what is stuck.
- **Capacity Safety — No Unbounded Self-Action:** a stuck removal is tried once per pass, and a pass comes after a start of the server or every six hours. It copies nothing while it is stuck, so the cost of a try stays small and does not grow.

### Framework generality

It is about the spare copy each machine keeps of the version it is running, and what is left when making it is cut short.

## Member: An unproven message is asked about once a minute, not every 15 seconds

- **Harm:** every 15 seconds the retry pass takes each delivered message older than five minutes, reads its file again and looks into the receiver’s session record. When that record cannot tell whether the message was read, nothing is written, and 15 seconds later the same two reads come again, until the message’s time is over. In the record of standstills of 26 December the single message reads made up about 2.5 percent of the server’s standstill.
- **Smallest change:** when the record cannot tell, that message is asked about again after one minute. A short list in memory holds the time; an entry goes when its minute is over.
- **Left out on purpose:** when a message expires, the end for a missing acknowledgement, the retries of queued messages, a clear answer "not read", the first look after five minutes, and the first look after a restart.

### Summary of the change

DeliveryRetryManager.ts remembers for one minute that the receiver’s record could not tell, and does not read that message again in that minute.

### Decision-point inventory

One: may this message be asked about again already? Only after the answer "cannot tell" does a minute pass first.

### 1. Over-block

No message is left out for good: each one is asked about again after its minute.

### 2. Under-block

Expiry and the acknowledgement deadline are tested before the new condition and still let the message through.

### 3. Level-of-abstraction fit

Simplest sound route: the retry pass itself, at the condition that already decides whether a delivered message is due.

### Framework generality

It is about delivered messages whose receiver’s session record cannot show whether they were read.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The other parts of the pass never see the new list: it applies only to delivered messages without another reason to be handled.

### 6. External surfaces

None. No page, button, message or number changes.

### 7. Multi-machine posture

Each machine looks after the messages in its own store; nothing crosses to another one.

### 8. Rollback cost

Reverting the commit brings the look every 15 seconds back; nothing is stored in a new form.

### Conclusion

The pass gives the same answers with a quarter of the reads for messages it cannot prove. After the installation the share of single message reads in the record of standstills is read once and compared with the hours before.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Entries leave the list by themselves after one minute, and it holds only an id and a time for messages the pass has just read. It can never hold more than the store itself, which the same pass already lists in every round. The looks end when the message’s time is over, as before; now there are fewer of them.

### Evidence pointers

tests/unit/delivered-means-read.test.ts. After the installation the share of single message reads in the record of standstills is read once and compared with the hours before.

### Seen before

- **Measured before the row:** 450 invented messages over 5 minutes: 9,000 file reads and 9,000 looks before, 2,250 and 2,250 after.
- **Tried by hand on both codes:** four cases with an invented store; only the repeated look differs.
- **Limit:** that the reads in the record come from this pass is concluded from their number per round, not counted message by message.
- **Limit:** what it saves is the reading, about 2.5 percent of the standstill at most. Writing messages is not touched.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named three points; all are answered here.

- **Why one minute (Judgment Within Floors):** a message waits five minutes before its first look. One minute more or less changes nothing for the sender, and nothing acts on the proof in between. An acknowledgement by the receiver still counts at once. A pace that adapts would need more state for the same saving.
- **Size of the list (Bounded Blast Radius):** it holds an id and a time for messages read in the last minute. That is never more than the store itself, which the same pass lists in every round.
- **Repeated looks (No Unbounded Loops):** they end when the message’s time is over, as before. This change makes them fewer; it adds no loop.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** PASS on the code

- Read on 26 December 2026, the whole difference, on head 50e1444d. No finding.
- No message is passed over that is due for something else: expiry and the acknowledgement deadline stand before the new condition and still let the message through.
- It applies to delivered messages only; queued and undelivered ones and those still being sent never reach it. A clear "not read" sets no entry.
- The list empties itself in every round, and a new start asks at once.

Tier 1. Runtime file: src/messaging/DeliveryRetryManager.ts. Test file: tests/unit/delivered-means-read.test.ts.

- **Harm removed.** Every 15 seconds the retry pass takes each delivered message older than five minutes, reads its file again and looks into the receiver’s session record. When that record cannot tell whether the message was read, nothing is written, and 15 seconds later the same two reads come again, until the message’s time is over. In the record of standstills of 26 December the single message reads made up about 2.5 percent of the server’s standstill.
- **Smallest change.** When the record cannot tell, that message is asked about again after one minute. A short list in memory holds the time; an entry goes when its minute is over.
- **Left out on purpose.** When a message expires, the end for a missing acknowledgement, the retries of queued messages, a clear answer "not read", the first look after five minutes, and the first look after a restart.
- **Over-block and under-block.** Over-block and under-block: nothing is blocked or let through.
- **Failure.** If the server starts anew, the list is empty and every message is asked about at once, as before.
- **Does the server wait?** A proof that appears between two looks is seen up to 45 seconds later than before. Nothing else waits. One minute is a fifth of the five minutes a message already waits before its first look, so the later sight changes nothing for anybody; a pace that adapts would need more state for the same saving.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks after the messages in its own store; nothing crosses to another one.
- **External surfaces.** None. No page, button, message or number changes.
- **Rollback.** Reverting the commit brings the look every 15 seconds back; nothing is stored in a new form.

### Seen before

- **Measured before the row:** 450 invented messages over 5 minutes: 9,000 file reads and 9,000 looks before, 2,250 and 2,250 after.
- **Tried by hand on both codes:** four cases with an invented store; only the repeated look differs.
- **Limit:** that the reads in the record come from this pass is concluded from their number per round, not counted message by message.
- **Limit:** what it saves is the reading, about 2.5 percent of the standstill at most. Writing messages is not touched.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named three points; all are answered here.

- **Why one minute (Judgment Within Floors):** a message waits five minutes before its first look. One minute more or less changes nothing for the sender, and nothing acts on the proof in between. An acknowledgement by the receiver still counts at once. A pace that adapts would need more state for the same saving.
- **Size of the list (Bounded Blast Radius):** it holds an id and a time for messages read in the last minute. That is never more than the store itself, which the same pass lists in every round.
- **Repeated looks (No Unbounded Loops):** they end when the message’s time is over, as before. This change makes them fewer; it adds no loop.

### Framework generality

It is about delivered messages whose receiver’s session record cannot show whether they were read.

## Member: The usage scan prepares its question once

- **Harm:** the usage scan compares every transcript file with its last checkpoint. For each file it prepared the same database question from the start again, on the server’s main thread, although almost no file has changed. No single stop is long, but it adds up over the whole day, and while the server works on it, it answers nobody. Seen in the record of standstills on 26 December 2026.
- **Smallest change:** the question is prepared once for the list and then asked for each file. An empty list, or a ledger that is being closed, ends before it.
- **Left out on purpose:** which files count as changed, the order, the marks for a partial listing, what is written, and the synchronous form of the scan. Every file is still compared with its checkpoint of that moment.

### Summary of the change

filterChangedAsync in UsageLedger.ts prepares its statement before the loop over the files.

### Decision-point inventory

One: is this file the same as at its checkpoint? The rule is unchanged.

### 1. Over-block

No file is left out: each one is compared as before.

### 2. Under-block

A checkpoint written during the pass is seen, because each file is still asked for at its turn.

### 3. Level-of-abstraction fit

Simplest sound route: the usage ledger itself, at the one loop that repeats the question.

### Framework generality

It is about one database question that the usage scan prepared again for every transcript file.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The scan yields between its groups of files as before. The ledger’s closing is checked before the statement is made and again for each file.

### 6. External surfaces

None. No page, button, message or number changes.

### 7. Multi-machine posture

Each machine scans its own files with its own ledger; nothing crosses to another one.

### 8. Rollback cost

Reverting the commit brings the repeated preparation back; no stored data has a new form.

### Conclusion

The scan does the same work with less time on the main thread. After the installation the share of the usage scan in the record of standstills is read once and compared with the hours before.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing repeats itself: one statement per list, gone after the pass.

### Evidence pointers

tests/unit/UsageLedger.asyncScan.test.ts. After the installation the share of the usage scan in the record of standstills is read once and compared with the hours before.

### Seen before

- **Measured before the code:** 100,000 invented rows, main thread, median of five passes: 601 ms with a new statement per file, 263 ms with one statement for the list. A second program gave 635 and 310 ms.
- **Not chosen:** reading the table in slices took 182 ms but holds about 21 MB for the pass; asking for 64 files at a time took 188 ms and needs more code. The smaller change was taken.
- **Limit:** the time of the live scan was not measured. The numbers are from invented rows.
- **Limit:** each file still costs one question; only its preparation is saved.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named no point.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** PASS on the code

- Read on 26 December 2026, the whole difference, on head bcd26bac. No finding.
- One statement per list; a closed ledger ends before it and between the files; nothing else moved.
- The reader worked out the expected counts independently: three places with files, three rounds, so 3 and 9.
- Asked for: the paper says that the time of the live scan was not measured. It does.

Tier 1. Runtime file: src/monitoring/UsageLedger.ts. Test file: tests/unit/UsageLedger.asyncScan.test.ts.

- **Harm removed.** The usage scan compares every transcript file with its last checkpoint. For each file it prepared the same database question from the start again, on the server’s main thread, although almost no file has changed. No single stop is long, but it adds up over the whole day, and while the server works on it, it answers nobody. Seen in the record of standstills on 26 December 2026.
- **Smallest change.** The question is prepared once for the list and then asked for each file. An empty list, or a ledger that is being closed, ends before it.
- **Left out on purpose.** Which files count as changed, the order, the marks for a partial listing, what is written, and the synchronous form of the scan. Every file is still compared with its checkpoint of that moment.
- **Over-block and under-block.** Over-block and under-block: nothing is blocked or let through.
- **Failure.** If the question cannot be prepared, the round ends with that error, as it did when the first file failed to prepare it.
- **Does the server wait?** No wait is added; the server stands still for a shorter time in every round of the scan.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine scans its own files with its own ledger; nothing crosses to another one.
- **External surfaces.** None. No page, button, message or number changes.
- **Rollback.** Reverting the commit brings the repeated preparation back; no stored data has a new form.

### Seen before

- **Measured before the code:** 100,000 invented rows, main thread, median of five passes: 601 ms with a new statement per file, 263 ms with one statement for the list. A second program gave 635 and 310 ms.
- **Not chosen:** reading the table in slices took 182 ms but holds about 21 MB for the pass; asking for 64 files at a time took 188 ms and needs more code. The smaller change was taken.
- **Limit:** the time of the live scan was not measured. The numbers are from invented rows.
- **Limit:** each file still costs one question; only its preparation is saved.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named no point.

### Framework generality

It is about one database question that the usage scan prepared again for every transcript file.
