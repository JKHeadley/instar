# Side-Effects Review — Group: three small repairs of a server and a watchdog that lose time

**Version / slug:** `group-three-small-repairs`

**Change class:** correction — corrects: observed: in December 2026 the server stood still 45 times in four hours in its health check and 1,093 times in five days while it saved unchanged promises, and the session watchdog ended 20 `cut` or `tee` commands of running pipelines — surface: the health check, the minute check of promises and the watchdog's existing pipeline protection

1. **Harm, one per member:** the health check stood the server still 45 times for more than a second in four hours on 23 December 2026, 104 seconds together. The session watchdog ended 20 `cut` or `tee` commands at the end of running pipelines from 16 to 23 December. The batch save that the minute check of promises uses stopped the server 1,093 times from 18 to 23 December, 661 seconds.
2. **Smallest change:** one character in one query; three entries in two lists; two places in the class that keeps the promises.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The failure count of the health check reads only the rows of its window | group-three-small-repairs.md | upgrades/side-effects/three-small-repairs.eli16.md |
| The session watchdog leaves `cut` and `tee` at the end of a running pipeline alone and passes over finished commands | group-three-small-repairs.md | upgrades/side-effects/three-small-repairs.eli16.md |
| A repeat check with the same result does not write the promises file, and the note about an ended block is kept | group-three-small-repairs.md | upgrades/side-effects/three-small-repairs.eli16.md |

The three members share no file. Each was reviewed alone by somebody other than its author. They are tested and landed together, so no version with only some of them exists.

## Decision points

- **Why together:** one full test run serves three changes. Each can be undone alone, because no file is shared.
- **Interactions between the members:** the health check, the watchdog and the promises do not call the changed code of one another.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** none; the watchdog acts less often.
2. **Under-block:** a `cut` or `tee` that really hangs is noticed after 10 minutes instead of 3.
3. **Level of abstraction:** each repair is in the class that caused the harm.
4. **Signal vs authority:** no authority is added; the watchdog uses an existing one less.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** the "Last verified" date on another machine can be older than the last check. Nothing else changes.
7. **Multi-machine posture:** health count and watchdog are machine-local by design; promises are replicated as before, on real changes.
8. **Rollback cost:** revert the commit, or one member's files. No stored form changes.

## Self-action

unbounded-self-action: closure guard. Nothing new repeats. The existing stop in `markBlockerClearTelemetryComplete` now works, because the note it looks for is kept.

## Seen before

- **Searched:** each member's cause in source, tests, pull requests and release notes (2026-12-23).
- **Found:** an earlier repair of 21 June for the promises file; the protection for `tail` and similar commands in the watchdog; none for the health check.
- **Differs:** see each member's section.

## Constitution check

One run on the combined text, 111 standards, 2 advisory findings, no code change:

- **Rule 2 (a crash can lose check notes):** accepted on purpose. What is lost is "checked again, same result". The next check, 15 seconds after the start, makes a new note. A promise, its status and any changed result are saved at once.
- **Judgment within floors (the ten minutes for `cut` and `tee`):** the number is not new. It is the limit `tail` and `sort` already have in the same list. After it the judge still decides, and a producer that hangs is judged after three minutes as before.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: The health check reads one day, not the whole history

1. **Harm:** in 45 server freezes above one second between 06:35 and 10:33 PT on 2026-12-23, `GET /health` filled at least half of the freeze: 104 seconds together, the longest 6.8 s. In 16 more it was the longest step by name but less than half; they are not counted. The log is capped at 60 such lines an hour, so the true number is higher.
2. **Smallest change:** one character. `GROUP BY +feature` in `reliability()` of `src/monitoring/FeatureMetricsLedger.ts` keeps SQLite off the (feature, ts) index, so it searches by time.
3. **Left out:** a new index; moving the count to another thread; a longer refresh interval; the other queries of the same file, which run on request and not every 15 seconds.

### Summary

Tier 1: one character and a comment in one source file, and one unit test file. A revert undoes it; nothing is saved and no index is built.

### Decision points

- **Base:** 003fec91. The source file is identical on main 71d0559b.
- **Which setting removes it?** None.
- **`+feature` instead of `INDEXED BY`.** Both give the same plan (median 10 and 14 ms in 15 alternating runs, 66 ms before). `INDEXED BY` fails with an error if the index is missing; `+feature` then only becomes slow again.
- **Proven and not proven.** Proven: the plan, the pages and the times on the live file while it is in memory. Not proven: that the freezes of several seconds are this count. Their spacing of 15 seconds and more fits its interval, and nothing else in the health check has that interval. After the install `healthComponentMs.reliability` shows it.

- **The 24 hours are not new.** The caller has asked for them since before this change. Older rows are still stored and still shown by the metrics pages.
- **Constitution check:** one run on the draft, 111 standards, 2 advisory notes (the 24 hours; machine-local), both answered here, no code change.

### Side-effects questions

1. **Over-block:** none; it is a count.
2. **Under-block:** other causes of a freeze remain.
3. **Level of abstraction:** the query itself; no new part.
4. **Signal vs authority:** a signal only, with the same value as before.
5. **Interactions:** a caller without a window (all time) reads every row, as before. The only caller in the server asks for 24 hours.
6. **External surfaces:** none change. The health answer has the same fields and values.
7. **Multi-machine posture:** machine-local by design. The answer is about one server's own health, and each machine records and counts its own calls; a sum over machines would hide which one is ill.
8. **Rollback cost:** revert the commit.

### Self-action

unbounded-self-action: closure n/a. Nothing new repeats; an existing repeat reads less.

### Seen before

- **Searched:** the count's name and the source file in pull requests and history (2026-12-23).
- **Found:** none found for this cause.
- **Differs:** first repair of it.

### Tests

`tests/unit/FeatureMetricsLedger-reliabilityPlan.test.ts`, 2 tests. The first takes the statement that really runs and asks SQLite for its plan; it fails without the change. The second counts features and error classes inside and outside the window; it passes before and after, because the answer does not change.

### Second-pass review

**Reviewer:** Echo's session for bugs, not the author. Before the build it confirmed the count and the plan on the live file and warned that `INDEXED BY` fails without the index. Its verdict was given on the member alone.

## Member: The watchdog leaves the end of a running pipeline alone

### Three questions

1. **Harm removed, and how often:** from 16 to 23 December 2026 the watchdog on one computer ended 192 commands. 15 were `cut` and 5 were `tee`, each the reading end of a pipeline, 181 to 410 seconds old. 22 further entries, on two finished commands, were signals or end-session requests that could not work; 5 of them asked to end the session. The cost is session time: the output is lost and the work is repeated. No full test run was lost to it.
2. **Smallest change:** three entries in two lists that exist. No setting does this: the existing ones move the time limit for every command.
3. **Left out on purpose:** `grep`, `sed` and the other 14 filters ended that week. Their first word may be a pattern or a file, so a list entry alone does not tell them apart. The judge and the time limits stay as they are.

### What is known and what is inferred

- Known: the 192 entries, their command text, age and level, read from the watchdog's own record.
- Inferred: that a producer was still running in the 20 cases. A `cut` or `tee` ends by itself when its producer does, but the record does not name the producer.

### What changes

`cut` and `tee` get the treatment `tail` and `sort` already have: at least 10 minutes before they are looked at, no action while another program of the same pipeline runs, and no action without a verdict of the judge. A command shown as `<defunct>` is passed over when the watchdog looks for a stuck command.

### 1. Over-block

None. The watchdog acts less often than before.

### 2. Under-block

A `cut` or `tee` that really hangs is noticed after 10 minutes instead of 3. If its producer hangs, the producer is a command of its own and is judged after 3 minutes as before. A finished command needs no action.

### 3. Level-of-abstraction fit

Both lists were made for these cases.

### 4. Signal vs authority compliance

No new authority. An existing one is used less.

### 4b. Judgment-point check

No new judgment. The judge still decides on every other command.

### 5. Interactions

The list of passed-over commands is also used when the watchdog looks for a running program of the same pipeline. A finished program no longer counts as running there, which is correct. The search goes on after a finished command, so a stuck one behind it is found; a test covers this.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Work that takes several minutes is not repeated because its output was cut off.

### Self-action
unbounded-self-action: no new loop, timer or retry. One endless repetition ends: the signals to a finished command.

### Simplest robust route
simplestRobustRoute: this is it. Judging the whole pipeline instead of one command would replace a working protection.

### 7. Multi-machine posture
machine-local BY DESIGN: it watches the processes of its own machine.

### Team posture
No person's content is stored or shown, and who may act does not change.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the pipeline protection, the excluded commands and their tests
- **Found:** the protection for `tail` and similar commands, and the rule for sleeping loops
- **Differs:** neither knew `cut`, `tee` or a finished command.

### Second-pass review

**Reviewer:** Gemini Support (non-author). Asked for on 2026-12-23; the answer was given on the member alone.

## Member: A repeat check does not rewrite the promises file

1. **Harm:** saving the promises file stopped the Studio's server 2,229 times from 18 to 23 December, 1,285 seconds in all (logs/sync-calls.jsonl, blocking calls over 0.2 seconds). 1,093 of these stops, 661 seconds, came from the batch save that the minute check uses.
   In addition, every five minutes the server saved the file nine times more for a note that was lost each time it was saved. Seen on 23 December: 9 ended blocks in the store, 0 with the note, one promise at version 29,000. At that pace it is about 2,600 needless saves a day. The log has 145 slow saves in close groups (81 seconds) that fit this, but it is not proven that they all come from it.
2. **Smallest change:** a check with the same result as before changes only the row in memory. It is saved with the next real change. For the lost note, one line: the save step reads a promise's blocker history from the new row, not from the old one.
3. **Left out:** the saves after changes to a single promise (1,136 stops, 624 seconds); making the file smaller; saving the counters at shutdown.

### Summary

Tier 1: two places in one source file and two test files. Saves per minute check without a changed result: before 1, after 0. Saves per five-minute round for ended blocks on the Studio: before 9, after the first round 0. The way the file is written is not touched: a second file is written and swapped in.

### Who reads what a crash can lose

A crash can lose the last values of verificationCount, violationCount, lastVerifiedAt and, for a one-time promise that is checked as kept, resolvedAt. The first check, 15 seconds after the start, sets both dates again. Every reader in src and dashboard:

- **The clean-up at start** (CommitmentTracker, backfillUnverifiableOneTimeActions) asks only whether the counts are above zero, on promises without a check method. The minute check does not count those.
- **Evidence for closing a promise** (PromiseReview, resolveRef) compares the date of a cited promise. In the 15 seconds after a start an older date can make it refuse the evidence; the promise then stays open.
- **The label of a snapshot** for the check of completion claims (server/routes) is built from memory, as before.
- **The "Last verified" line** on the promises page shows the date. On another machine it now stays at the last real change.
- **Reminders and "at risk"** (PromiseBeacon, CheckInReminderReconciler) read none of these fields.
- **Other machines** compare replicationSeq and lastMutatedSeq. A repeat check raises neither, nor the version. So a restart cannot reuse a number that another machine has already seen.

### Decision points

- **Base:** 003fec91.
- **"Same result" means the same status.** The check builds the new row itself and changes nothing else but its counters and dates. The blocker history changes only with the status or the blocker, and both are equal.
- **The date resolvedAt of a one-time promise** moves with every check today. It still does, in memory. Comparing it as well would save the file every minute again.
- **A single check outside the minute check** takes the same way.
- **The blocker history comes from the new row.** Every change to a promise starts from a copy of the old row, so the history is the same unless the change itself touches it. The only change that does is the one that sets this note.
- **The specification expects this note** (docs/specs/throughput-metrics.md): an ended block without it is never removed for its age. Without the note none could ever be removed.
- **Which setting removes it?** None.

### Side-effects questions

1. **Over-block:** none.
2. **Under-block:** any real change still writes the whole file.
3. **Level of abstraction:** the check knows whether its result is new; the save does not.
4. **Signal vs authority:** no decision is added or removed.
5. **Interactions:** if a change to the same promise is being prepared while a check runs, one count can be lost. The change itself is not. At 64 blocks in one promise, the oldest ones with the note can now be dropped, as the specification says.
6. **External surfaces:** the "Last verified" date on another machine, see above. Other machines are sent fewer unchanged promises.
7. **Multi-machine posture:** promises are replicated as before, on real changes. The check notes are machine-local by design between real changes.
8. **Rollback cost:** revert. The stored form does not change.

### Self-action

unbounded-self-action: closure guard. The existing stop in `markBlockerClearTelemetryComplete` (note present, nothing to do) now works, because the note is kept.

### Seen before

- **Searched:** the save of the promises file in source, tests and release notes (2026-12-23).
- **Found:** the repair of 21 June, which made one save per minute check out of one per promise.
- **Differs:** that one save was written even with nothing new in it.
- **The lost note:** no test covered it. That is why it was not seen.

### Tests

`tests/unit/CommitmentTracker-verify-batches-saves.test.ts`: five repeat checks write nothing, raise no number for other machines and still count; the counters are saved with the next real change; after a crash every promise and its status is there; after a restart another machine still gets the next change; a changed result is saved at once in both directions.

`tests/unit/CommitmentTracker-blocker-lifecycle.test.ts`: the note is kept, and later rounds write nothing, also after a restart; an open block gets no note; the note survives a second block.

The older test for one save per sweep now changes the setting first. Its sweep was a repeat check, which no longer saves.

### Constitution check

The two parts were checked in separate runs of 111 standards each, with one finding each. Both are answered here.

- **Rule 2 (a crash can drop check notes without a record of the loss):** accepted on purpose. What is dropped is "checked again, same result". The next check, 15 seconds after the start, makes a new note, and every reader of these fields is listed in the group record. A promise, its status and any changed result are saved at once. A separate record of dropped notes would need the very save this change removes.
- **Rule 62 (the repeat every five minutes has no backoff if a save fails):** it has one, in `BlockerLifecycleService.reconcile`: after a failure the wait doubles up to five minutes, and after six failures it pauses for 15 minutes. This change does not touch it. The endless repeat came from saves that succeeded but lost the note.

### Second-pass review

**Reviewer:** Echo's session for small failures, not the author. Its verdict was given on the member alone.
