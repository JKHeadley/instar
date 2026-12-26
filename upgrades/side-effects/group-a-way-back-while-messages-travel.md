# Side-Effects Review — Group: a step back a version works while messages are being delivered, and a run lost to a restart is no alarm

**Version / slug:** `group-a-way-back-while-messages-travel`

**Change class:** correction — corrects: observed: with live delivery records every rollback was refused, and without them an outdated record would have chosen a much older version; reported on 16 December 2026 and seen again on 24 December 2026: a notice said that a scheduled job was not running, five minutes after the server itself had restarted — surface: going back to the previous version and the notice about scheduled jobs that stay silent

1. **Harm, one per member:** (1) While records of messages on their way to a Codex session exist, every way back to the previous version was refused, and on a busy machine there are always some. An outdated rollback record would have led back to a much older version. (2) On 24 December 2026 a notice said that a job was not running, five minutes after the server had started and five minutes before the next run of the job. Such notices bury the true ones.
2. **Smallest change:** (1) Only a manual rollback request compares the built code of both versions that handles those records, and goes back to the local copy if it is the same; a rollback record counts only while it names the installed version. (2) The scheduler remembers when it started. If exactly one scheduled time was lost just before that, the check waits for the next own time of the job and the same grace period.
3. **Left out:** (1) A rollback while the server is stopped, a rollback that starts by itself, and the two other places that ask the same lock. (2) Two lost times, a job whose next time is more than 60 minutes after the start, a job tied to another machine, a run still at work, and the limit of one notice in 24 hours.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A manual request to go back to the previous version is carried out while messages are on their way, if both versions treat them the same | group-a-way-back-while-messages-travel.md | upgrades/side-effects/a-way-back-while-messages-travel.eli16.md |
| The notice about a silent job waits for the next own time of the job when one run was lost to a restart | group-a-way-back-while-messages-travel.md | upgrades/side-effects/a-way-back-while-messages-travel.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** Two versions whose delivery code differs only in a comment, or only elsewhere in a long function that also handles deliveries, are still refused.
2. **Under-block:** The comparison shows that the code it covers is equal. An earlier exit from the same long function, or a helper that names none of the records, is not seen; the store of the records refuses a step it does not know. A job that really stopped at the restart is reported one own time later, at most an hour and the grace period.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The locks for other things are asked as before. The records are not touched, and with live records only the local copy may take over, never a fresh download. Only the moment of the check changes. The runs of the jobs and the limit of one notice in 24 hours stay.
6. **External surfaces:** The text of a refusal is longer and names the file that stands in the way.; After a restart there are fewer notices about scheduled jobs..
7. **Multi-machine posture:** machine-local by design, as in each record.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The delivery records exist only for messages to codex-cli sessions. For claude-code, gemini-cli and every other program the step back is as before, except that an outdated rollback record is no longer followed. The notice about jobs is the same for every program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The step back: without the change exactly the 16 planned of the 18 cases of the rollback file fail, and the test file of the comparison cannot load; with it, joined with main, all 380 cases of the 25 named files pass (323 unit, 41 integration, 16 end to end), none skipped.
- The silent job: without the repair exactly the four planned of the 26 cases of the test file fail; with it, joined with main, all 1309 cases of the 107 named files pass (1030 unit, 113 integration, 166 end to end), and 3 more are switched off in main itself.

## 6b. Operator-surface quality

No new button. A refusal names a file.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all two runs completed; every point is answered in the member's record: one for the step back, 112 standards, eight findings that are answered in its record, one for the silent job, 112 standards, six possible points that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A step back is possible while messages are being delivered

Tier 1 by size, read by two people because it decides about a downgrade. Files: src/core/deliveryReaderComparison.ts (new), src/core/UpdateChecker.ts, tests/unit/delivery-reader-comparison.test.ts, tests/unit/rollback-with-live-deliveries.test.ts, one line each in tests/unit/identity-piece2c-build-fence.test.ts and tests/unit/update-checker-apply.test.ts, upgrades/next/rollback-with-live-deliveries.md.

- **Harm removed.** A machine with live delivery records had no permitted way back to the version it ran before. And a rollback record that a later install had not renewed would have led back past every version since.
- **Smallest change.** Only a manual rollback request gets the comparison. The route's default is manual; that says nothing about who asked. The one that starts by itself after a crash or a version mismatch is refused with live records, as before. The two other places that ask the floor (a development build, an exact version) go on refusing.
- **Left out on purpose.** A rollback while the server is stopped. Any change to the records or to the floor file.

### The rule

- Every built file that names the records, their store or one of the few functions that type, order, close or clear a delivery takes part. Nobody keeps a list, so a new file or a new use is found by itself.
- A file named after the records, or up to 40 kB, is compared whole. In a larger one a mention inside a class brings its complete method, however long; outside a class it brings the largest complete block of at most 120 lines, every condition it stands under, and its place in the order of the other mentions.
- A block counts as complete only when the JavaScript engine can compile it on its own. It is never run. Without such a block the whole file is compared.
- A file or block on one side only, a build that cannot be read, or a build in which nothing is found refuses.

### Review

- **Over-block.** Two builds whose delivery code differs only in a comment inside a method are refused. So are two builds in which a long method that also handles deliveries changed elsewhere.
- **Under-block, the remaining risk.** Outside a class an earlier exit from the same long function is not seen, nor is a helper that names none of this. A newer version could also use an unchanged store function in a new order, and the older one would meet a combination it never saw. The store itself refuses a step it does not know (InboundDeliveryStore.transition, its table of allowed steps), so this is limited to orders of known steps.
- **Order of the checks.** The target is settled first. Then the minimum build, custody, the floor, and every registered downgrade guard and hook are asked for that target, as before.
- **Things that change meanwhile.** With live records the installed version must be the running one. Before the swap lock is taken the generation of the install folders must be the one that was compared; when the kept local copy is put back, the two versions, or the absence of live records, are read once more inside the lock. The generation itself is not asked again there, because taking the lock for a swap renews it. If the first live record appears while a rollback prepares, it stops too. A downloaded version is only possible without live records; there the absence is asked right before the swap, outside its lock, so a first record in that last moment would not be seen.
- **Outdated or missing record.** A rollback that starts by itself then has no target, as before with a missing one; only a manual request may take the kept copy. A record counts only while it names the installed version, or the running one when the install folder cannot be read. The two old test cases had a record that named neither; they now say which version runs.
- **No unseen download.** With live records only the local copy may take over. If it fails its own check, the rollback stops instead of fetching the version anew.
- **After the change of version.** A delivery that was under way when the server stopped is marked uncertain at the next start and is not typed again; that is existing behaviour, held by tracked-physical-effect-crash-boundaries.test.ts and InboundDeliveryStore.test.ts, and both builds share that code or the rollback refuses.
- **Layer and authority.** See docs/signal-vs-authority.md. The floor keeps its authority to refuse. The comparison can only answer its question with "the same", and it refuses whenever it cannot tell.
- **Interactions.** The answer to "is there a rollback" now follows the same target, so it is yes when an older copy is kept although no record names it.
- **Cost.** Reading two builds takes some seconds, only during a rollback with live records. The files are read in the background; comparing the few largest ones holds the server for a fraction of a second each.
- **External surfaces.** The text of a refusal is longer and names a file inside the package.
- **Multi-machine posture.** Machine-local by design: each machine has its own install, records and previous copy.
- **Migration.** None. The older version needs to carry nothing of this.
- **Rollback cost.** Revert the commit; rollbacks with live records are then refused again.

### Seen before

- **Searched:** the specs and tests for the floor, the rollback and the kept copy.
- **Found:** the floor was built because an older version would type a message twice or lose it; docs/specs/rollback-keeps-previous.md keeps the previous copy on disk.
- **Differs:** both stay. New is only that the floor is satisfied when the code is shown to be the same.

### Constitution check

One run on the full text, 112 standards, eight findings.

- **Changed because of it.** For the local copy the absence of live records is now asked under the swap lock too. The comparison is also tested on real compiler output of the session manager, not only on made-up text. The release note says that no running server has gone back this way yet. The plain-language page no longer promises a next step.
- **Verify the State; Signal vs. Authority; Judgment Within Floors.** The comparison proves that the code it covers is equal, not that two versions are compatible in every respect; what it does not see is named above. Before, the floor refused always; the comparison can only open it where it finds equality, and every doubt refuses. The limits of 40 kB, 120 lines and 50 attempts are chosen, not derived: they bound the work, and measured on seven released versions every mention in a large file had its complete block. A wrong refusal costs what every rollback cost before.
- **Boundaries Come From Governance.** Automatic rollbacks were refused with live records before this change. It keeps that and widens only the manual request, which can be tried and watched first.

### Framework generality

The records exist only for messages to codex-cli sessions. For claude-code, gemini-cli and every other program the way back is as before, except that an outdated rollback record is no longer followed.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: A run lost to a restart is not reported at once

- **Harm:** when the server is off at the minute a job is due, that run is lost. The check then said "is not running" before the job had its next own time. Seen on 24 December 2026: a job that runs every ten minutes had last succeeded at 17:50, the server started at 18:00, the notice came at 18:05, and the next run was due at 18:10. Such notices bury the true ones.
- **Smallest change:** the scheduler remembers when it started. If exactly one scheduled time was lost just before that, the check waits for the job's next own time and the same grace period.
- **Left out on purpose:** a deadline that had run out before the start, two lost times, a job whose next time is more than 60 minutes after the start, such as a daily one, a job tied to another machine, a run still at work, and the limit of one notice in 24 hours.

### Summary of the change

The scheduler keeps its start time in memory. The check uses the second scheduled time after the last success instead of the first one only if the first passed before the start, its deadline had not run out at the start, and the second is still ahead by at most 60 minutes. Tier 1, the lightest of the review levels: one file, one comparison, undone by a revert.

### Decision-point inventory

One: whether a missed time may be the fault of the restart. It can only move the notice to the job's next own time, once.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The start time does not prove that the server was off at the scheduled minute. A job that failed to start just before a restart also gets one more own time. It is reported after that.

### 3. Level-of-abstraction fit

Simplest sound route: the check itself, which is the one place that decides when a silent job is reported.

### Framework generality

No difference: the check looks at times only, not at the framework a job runs on.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The catching up after a start is unchanged: it runs jobs that are later than one and a half intervals, and the check now waits for the others. The rule for runs still at work and the notices about failed jobs are unchanged.

### 6. External surfaces

The notice "is not running" comes later or not at all after a restart. Its text, its link and its limit stay as they are. No route, setting or stored field.

### 7. Multi-machine posture

Each machine remembers its own start, in memory only. Nothing is shared or stored.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A single run lost to a restart no longer raises a notice before the job had its next chance. A job that stopped just before a restart is reported one interval later; every other silence is reported as before. The real check with a made-up job and a simulated clock. For stops of two minutes, begun at each minute of an hour, notices before the job's next own time went from 12, 18, 12, 9, 6 and 3 of 60 to none, for jobs every 5, 10, 15, 20, 30 and 60 minutes.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/job-continuity-alert.test.ts. The real check with a made-up job and a simulated clock. For stops of two minutes, begun at each minute of an hour, notices before the job's next own time went from 12, 18, 12, 9, 6 and 3 of 60 to none, for jobs every 5, 10, 15, 20, 30 and 60 minutes.

### Seen before

- **Searched:** the check, its timer, the catching up after a start, the tests that name them, what has landed lately, open pull requests and waiting changes.
- **Found:** the catching up after a start does not run a job that is less than one and a half intervals late, because its next time is near. The check did not know this and called the job stopped.
- **Joins:** three waiting changes touch other places in the same file and join without a conflict. They are never published beside this one.

### Constitution check

One completed run, 112 standards, six possible points, answered here.

- **Why only one lost time (Judgment Within Floors)?** After a longer stop the catching up at the start runs the job at once, so it needs no waiting. Two lost times with no run after them are what the notice is for. This also keeps a server that restarts again and again from hiding a job that has stopped.
- **Why 60 minutes (Judgment Within Floors)?** It is the limit the catching up already uses: a job whose next time is more than an hour away is run right after the start. Such a job, for example a daily one, needs no further time and gets none.
- **Why one notice in 24 hours, and why one and a half intervals (Judgment Within Floors, two points)?** Both are older than the change and are not touched.
- **Does the start time prove that the restart was the cause (Verify the State, Not Its Symbol)?** No, and the review says so. A job that failed just before a restart also gets one more own time, and is reported after it. The conclusion now says this too.
- **Why no real restart (Bug-Fix Evidence Bar)?** The cases use the real check with a simulated clock. A look at the notices after a real restart, with this version installed, is in the list of looks that Claude Builder One owes.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of d1736696 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The due time is counted from the last success, so a restart does not move it. A second restart falls behind the deadline and is judged as always.
2. A next time more than an hour after the start gives no further time. The daily job is a case of its own.
3. The check for a job tied to another machine stands before the new lines and is untouched.
4. The five control cases hold the borders.
5. Known cost: a job of every ten minutes that really stops at a restart is named after 15 to 20 minutes instead of 6.
6. The planned red run is exactly four of the new cases.
7. The change is never open beside another change of JobScheduler.ts.
8. With the folder tests the list goes over the limit of the screen. They are set apart, and they are still owed in the full joined run.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts. Test file: tests/unit/job-continuity-alert.test.ts.

- **Harm removed.** When the server is off at the minute a job is due, that run is lost. The check then said "is not running" before the job had its next own time. Seen on 24 December 2026: a job that runs every ten minutes had last succeeded at 17:50, the server started at 18:00, the notice came at 18:05, and the next run was due at 18:10. Such notices bury the true ones.
- **Smallest change.** The scheduler remembers when it started. If exactly one scheduled time was lost just before that, the check waits for the job's next own time and the same grace period.
- **Left out on purpose.** A deadline that had run out before the start, two lost times, a job whose next time is more than 60 minutes after the start, such as a daily one, a job tied to another machine, a run still at work, and the limit of one notice in 24 hours.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a job that really stops at the moment of a restart is reported later, by at most one interval and never more than an hour: every ten minutes, after 15 to 20 minutes instead of 6.
- **Failure.** Without a known start the check judges as before. If the server restarts again and again, a second lost time or a deadline that has run out is reported as before.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine remembers its own start, in memory only. Nothing is shared or stored.
- **External surfaces.** The notice "is not running" comes later or not at all after a restart. Its text, its link and its limit stay as they are. No route, setting or stored field.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the check, its timer, the catching up after a start, the tests that name them, what has landed lately, open pull requests and waiting changes.
- **Found:** the catching up after a start does not run a job that is less than one and a half intervals late, because its next time is near. The check did not know this and called the job stopped.
- **Joins:** three waiting changes touch other places in the same file and join without a conflict. They are never published beside this one.

### Constitution check

One completed run, 112 standards, six possible points, answered here.

- **Why only one lost time (Judgment Within Floors)?** After a longer stop the catching up at the start runs the job at once, so it needs no waiting. Two lost times with no run after them are what the notice is for. This also keeps a server that restarts again and again from hiding a job that has stopped.
- **Why 60 minutes (Judgment Within Floors)?** It is the limit the catching up already uses: a job whose next time is more than an hour away is run right after the start. Such a job, for example a daily one, needs no further time and gets none.
- **Why one notice in 24 hours, and why one and a half intervals (Judgment Within Floors, two points)?** Both are older than the change and are not touched.
- **Does the start time prove that the restart was the cause (Verify the State, Not Its Symbol)?** No, and the review says so. A job that failed just before a restart also gets one more own time, and is reported after it. The conclusion now says this too.
- **Why no real restart (Bug-Fix Evidence Bar)?** The cases use the real check with a simulated clock. A look at the notices after a real restart, with this version installed, is in the list of looks that Claude Builder One owes.

### Framework generality

No difference: the check looks at times only, not at the framework a job runs on.
