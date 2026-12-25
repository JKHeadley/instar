# Side-Effects Review — Group: the server does less of the same work twice

**Version / slug:** `group-less-of-the-same-work-twice`

**Change class:** correction — corrects: observed: a report (2b29b527) of 22 December 2026 of two jobs that stood as running for about 19 hours after their session was gone, with 500 skipped runs; four mornings since 22 December 2026 on which the same three lapsed audits were announced and nobody acted; on 25 December 2026 the server read the whole archive of finished evolution items at every sign of life of another machine, although each machine is asked for news only every 15 minutes; since 24 December 2026 a server reported three times that one read of its failure cases held it for several hundred milliseconds; on 25 December 2026 89 of the 100 stored faults of a server were one feature, so the list reached back only seven hours — surface: the job scheduler and the audit register of the project and the exchange of finished evolution items between machines and the comparison of failure cases between machines and the stored list of faults of a server

1. **Harm, one per member:** (1) A scheduled job is not started while its last run still goes on. Two jobs of one minute stood as running for about 19 hours although nothing was running any more; 500 runs were skipped, and five restarts did not help. (2) Every morning since 22 December the same three lapsed audits were announced to their owners, four mornings by now, and nobody acted on them. (3) Every 30 seconds the server looks at each other machine and asks whether it is time to fetch news for the archive. To answer that it read the whole archive each time, and the server does nothing else while it reads. (4) The server compares its list of failure cases with the other machines about every ten minutes and removes secrets from every case first. A case can have many episodes, and the whole case was cleaned again for each of them. The server does nothing else during that time and reported stalls of several hundred milliseconds. (5) The server keeps the last 100 faults in a file, and a job looks for patterns in it every four hours. One feature reported the same thing every few minutes and filled almost all places, so every other fault left the list after a few hours.
2. **Smallest change:** (1) The check that finds such dead entries every five minutes no longer needs another job waiting in the queue. (2) Their three rows move to the retired list of the register, each with its reason and with what it does not cover. (3) The question is answered from the small file that holds only the waiting times; the archive is read only when a machine is due. (4) The case is cleaned once per pass and used again for its own episodes. (5) When the list is full, the oldest entry of the most frequent feature leaves, no longer the oldest entry of all.
3. **Left out:** (1) the rule that a job never runs twice at the same time, and the entries in the history; why the two entries stood for 19 hours is not proven. (2) the check of the register, its daily reader and the four other audits. (3) the 15 minutes, the fetching itself, how the archive is saved and checked, and what happens with a damaged file. (4) the cleaning of every single episode, the size limit, the order, the names and check sums of the entries, and the refusal of a damaged case. (5) the limit of 100, the form of the file, what is reported to people, the health view, and the job that reads the list.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A job that is really running is left alone | group-less-of-the-same-work-twice.md | upgrades/side-effects/less-of-the-same-work-twice.eli16.md |
| No audit is marked as done | group-less-of-the-same-work-twice.md | upgrades/side-effects/less-of-the-same-work-twice.eli16.md |
| What is exchanged, and how often, stays the same | group-less-of-the-same-work-twice.md | upgrades/side-effects/less-of-the-same-work-twice.eli16.md |
| Every episode is still cleaned by itself | group-less-of-the-same-work-twice.md | upgrades/side-effects/less-of-the-same-work-twice.eli16.md |
| The list still holds 100 faults | group-less-of-the-same-work-twice.md | upgrades/side-effects/less-of-the-same-work-twice.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in the project register, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A rare old fault can stay in the list for a long time; each entry carries its time.
2. **Under-block:** A session whose state cannot be told still counts as running, so its job waits as before. The three dropped audits are no longer called for; what nobody checks any more is written beside each. A missing or damaged note file still leads to a full read of the archive, as today. A feature that reports under a different name each time could still push others out; none does that today.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. 
6. **External surfaces:** a job whose last run is long over runs again by itself; the daily notice about three audits stops, for the maintainers of the project only; nothing new is shown; the server stands still a little less; what the machines exchange is the same; the server stands still less long; the list keeps more different faults.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

No member looks at the program a session runs in; claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added; the five-minute check for dead job entries exists already and now also runs with an empty queue.

## Tests

- The dead job entry: without the repair 9 of 10 cases of the test file pass and exactly the planned one fails; with it all 1255 cases of the 104 named files pass, 3 more are switched off in main itself.
- The audit register: no code and no test changes; its own check, compared with the copy on main, reports no problem and no overdue row for 26 December and 10 January.
- The archive: without the repair 37 of 38 cases of its test file pass and exactly the planned one fails; with it all 1266 cases of the 8 named files pass (1251 unit, 13 integration, 2 end to end), none skipped.
- The failure cases: without the repair 6 of 8 cases of the test file pass and exactly the two planned fail; with it all 140 cases of the 13 named files pass (129 unit, 2 integration, 9 end to end), none skipped. The output is compared byte for byte with the one before.
- The list of faults: without the repair 26 of 30 cases of the test file pass and exactly the four planned fail; with it all 2100 cases of the 145 named files pass (1789 unit, 250 integration, 61 end to end), none skipped.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

A scheduled job runs again by itself after a dead entry, and the server stands still less.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A job whose dead entry is cleared starts under the same rules as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all five runs completed; every point is answered in the member's record: two for the job entry, three for the audit register, one for the archive, one for the failure cases, one for the list of faults.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A dead job entry is cleared also when nothing else waits

- **Harm:** a scheduled job is not started while its last run still goes on. In one case two jobs of one minute stood as running for about 19 hours although nothing was running any more. 500 runs were skipped in that time, and five restarts did not help. The report calls it the fourth time.
- **Smallest change:** the check that finds such dead entries already runs every five minutes, but only if another job is waiting in the queue. This condition is gone.
- **Left out on purpose:** the rule that a job never runs twice at the same time, and the entries in the history. Why the two entries stood for 19 hours is not proven.

### Summary of the change

checkQueueProgress no longer returns early on an empty queue, so reconcileDeadJobSlots also runs when nothing waits. Tier 1, one condition.

### Decision-point inventory

None added.

### 1. Over-block

None. The guard against running twice is unchanged.

### 2. Under-block

If the session of a finished job still answers and its process still exists, the entry stays.

### 3. Level-of-abstraction fit

Simplest sound route: the check already exists and is careful; only its trigger was too narrow.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Three other changes of the day touch the same file in other places; they land one after the other.

### 6. External surfaces

Nothing new is shown.

### 7. Multi-machine posture

Each machine looks only at its own sessions. A machine on standby does not look, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A note that is no longer true does not block a job for hours. Two jobs on 22 December 2026: 247 and 253 skipped runs in about 19 hours.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing timer is used; it adds no loop.

### Evidence pointers

tests/unit/JobScheduler-reaper.test.ts. Two jobs on 22 December 2026: 247 and 253 skipped runs in about 19 hours.

### Seen before

- **Searched:** every place that decides whether a job still runs, the last changes to the timetable, and open changes in the same file.
- **Found:** a careful check exists that also looks whether the process is gone. A run that is skipped because the job seems to be running never enters the queue, so the check did not come just when it was needed.
- **Differs:** no new check and no new timer; the existing one is asked in more cases.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests, but the tests ran separately; both results stand in this record. The case with an empty queue and a dead entry fails without the change. Why the two reported entries stood for 19 hours is not proven, and the record says so.
- **Why every five minutes?** That is how often the check has always run, and this change does not touch it. It only no longer waits for another job in the queue.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The builder found the cause of the gap and proposed the solution.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. Only the first of two conditions is gone. The later one still ends the part that belongs to the queue.
2. Without a job noted as running the check returns before it asks the terminal program anything. The test counts that.
3. On a standby or read-only machine nothing is looked at, as before.
4. A living session and one that cannot be determined keep their entry; the test holds both.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts. Test file: tests/unit/JobScheduler-reaper.test.ts.

- **Harm removed.** A scheduled job is not started while its last run still goes on. In one case two jobs of one minute stood as running for about 19 hours although nothing was running any more. 500 runs were skipped in that time, and five restarts did not help. The report calls it the fourth time.
- **Smallest change.** The check that finds such dead entries already runs every five minutes, but only if another job is waiting in the queue. This condition is gone.
- **Left out on purpose.** The rule that a job never runs twice at the same time, and the entries in the history. Why the two entries stood for 19 hours is not proven.
- **Over-block and under-block.** None known. An entry is only freed if the session or its process is certainly gone.
- **Failure.** If the check cannot tell, the entry stays and it looks again after five minutes.
- **Does the server wait?** No. If no job is noted as running, nothing is asked. Otherwise one short look every five minutes.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks only at its own sessions. A machine on standby does not look, as before.
- **External surfaces.** Nothing new is shown.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that decides whether a job still runs, the last changes to the timetable, and open changes in the same file.
- **Found:** a careful check exists that also looks whether the process is gone. A run that is skipped because the job seems to be running never enters the queue, so the check did not come just when it was needed.
- **Differs:** no new check and no new timer; the existing one is asked in more cases.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests, but the tests ran separately; both results stand in this record. The case with an empty queue and a dead entry fails without the change. Why the two reported entries stood for 19 hours is not proven, and the record says so.
- **Why every five minutes?** That is how often the check has always run, and this change does not touch it. It only no longer waits for another job in the queue.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: Three dropped audits stop being announced every morning

### Summary of the change

Harm. Every morning since December 22 the same three lapsed audits are announced to their three owners and to the Chief of Staff, four mornings by now, and nobody acts on them. A notice that repeats and changes nothing teaches people to skip it.
Smallest change. The three rows move to the "retired" list of the register, each with its reason and with what it does not cover. The register already has that list for this purpose.
Left out. The check of the register, the daily reader and the four other audits stay as they are. No audit was run to convergence, and none is marked as done.

### Who decided

The register still names sessions that no longer run. The daily reader has sent their notices to a successor since the repair of CMT-5152, and the successor decided:

- keyword-intent-classification-audit: echo-engine-feature-optimization, taken over by echo-no-security-stalls.
- truncated-judgment-input: echo-pipeline-strategy, taken over by echo-jobs-projects-and-one-source-of-truth.
- llm-decision-accountability: echo-instar-benchmark, taken over by echo-project-momentum.

### Decision-point inventory

No decision in the program changes. The list of audits that must recur gets shorter by three.

### 1. Over-block

Nothing is refused.

### 1b. Simplest robust route

Use the retired list that the register already has. Keep.
Run the three audits today. Cut: one costs four to seven hours by the estimate of its owner, and the other two are covered for the usual form by a check on every commit or full run.
Move the dates. Cut: the notice would come back with nothing changed.
Silence the reader. Cut: it would then also hide an audit that matters.

### 2. Under-block

What nobody looks for by the calendar any more, said openly. Cut input: a cut that is not written in the form the check knows. A read on December 25 found two, both in src/intentAlignment/IntentReview.ts: the words of the person and the replies are shortened before the judge of a request sees them. The replies stand oldest first, so the newest are lost. No harm was seen, and the owner of that code has both. That read was a look through a list, not a full audit. Word lists: a new list inside a file on the exception list of the test, or outside the folders it reads, and unusual forms, which the test misses by design. Decision records: full input capture, correct outcomes and a match to the live prompt.

### 3. Level-of-abstraction fit

The register is the one place that says which audits recur, so the decision stands there.

### Framework generality

The change is framework-agnostic. It launches and addresses no session.

### 4. Signal and authority

The notice is information and gives no permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment by a model.

### 5. Interactions

The check of the register accepts a removed row only when it stands under "retired" with a reason; it does. The weekly workflow and the daily reader use the same check and see four rows. The old reports in docs/audits stay.

### 6. External surfaces

None. No route, page or message to a user changes.

### 7. Multi-machine posture

Unchanged. The register is a file in the repository.

### 8. Rollback cost

Revert the commit. The three rows and their notices come back.

### Installed agents

Nothing to migrate. Agents do not read this file; only the maintainers of the repository do.

### Conclusion

Tier 1. One register file, no code, reversible with one revert.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; one repeated notice ends.

### Evidence pointers

scripts/lint-required-audits.mjs, run against the copy on main: no problems, and no row overdue or never started on December 26 and on January 10. tests/unit/lint-required-audits.test.ts and tests/unit/lint-chain-completeness.test.ts name the register.

### Seen before

- **Searched:** the register, its check, its reader and the reports in docs/audits.
- **Found:** the "retired" list exists since the register was made and was empty until now.
- **Differs:** no row was retired before.

### Constitution check

One run on this record on December 25, completed, 112 rules, one possible violation: the record did not yet name the rule it falls under. Answered here.

The rule is *Iterative Audit to Convergence*. It says when an audit may be called thorough, and asks for a standing check where the fault can be written as one. It sets no calendar; the register does, and docs/specs/audit-never-started.md gives it the "retired" list with a reason. The first two audits have such a standing check. The third has none for the gaps named in section 2, so it is recorded as dropped and incomplete, not as done.

### Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations), who did not write the change

**Verdict:** PASS, by reading (6498c58d). Read the register's difference against main, the check that reads it, the keyword test, the input check and IntentReview.ts; the four remaining rows are unchanged and no reason claims more than the code does. Concur. A first reading asked for five corrections of the text, all taken. The reviewer ran no test.

## Member: The archive is not read for a machine that is not due

- **Harm:** every 30 seconds the server looks at each other machine and asks: is it time to fetch news for the archive? To answer that it read the whole archive each time, and the server does nothing else while it reads.
- **Smallest change:** the question is answered from the small file that holds only the waiting times. The archive is read only when a machine is due.
- **Left out on purpose:** the 15 minutes, the fetching itself, how the archive is saved and checked, and what happens with a damaged file.

### Summary of the change

EvolutionArchiveSync.onPeerRecorded reads readSyncPeers() first and returns when a note with the same url is not due. Every other case takes the existing path with the full read. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

None. A changed address or a missing note goes the way of today.

### 2. Under-block

A damaged archive is reported at the next visit that is due, up to 15 minutes later, and no longer at every sign of life; nothing is requested in between; other readers of the archive notice it at once as before.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that decides whether a machine is visited.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

No other open change touches these two files.

### 6. External surfaces

Nothing new is shown.

### 7. Multi-machine posture

Each machine asks for itself. What is exchanged between machines stays the same.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The archive is opened when there is something to do. The slow-call log of a running server showed these readings, and one full reading was timed on a copy of an archive: most of the time goes into parsing and checking, not into the file. For each reachable machine about 116 of 120 readings an hour are no longer needed. That number is calculated from the intervals, not yet measured in use.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop and no memory; it removes a repeated reading.

### Evidence pointers

tests/unit/evolution-archive.test.ts. The slow-call log of a running server showed these readings, and one full reading was timed on a copy of an archive: most of the time goes into parsing and checking, not into the file. For each reachable machine about 116 of 120 readings an hour are no longer needed. That number is calculated from the intervals, not yet measured in use.

### Seen before

- **Searched:** every place that reads the archive, the file with the waiting times, and open changes at the same places.
- **Found:** the waiting times already stand in a small file of their own since an earlier change. Only this question still read the big one.
- **Differs:** no copy of the archive is kept in memory.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **The reviewer ran no tests, so is the repair proven?** The reading and the proof are two separate things here, and the reading does not claim to be the proof. The proof are the runs named in this record: the new test on the old code must fail because the archive is opened although nothing is due, and the same test with the repair must pass, together with every test that names the two files. The change is not published without both.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. It chose the way beforehand (the small file instead of a copy in memory), so the independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests; it measured one full reading of the archive on a copy.

1. The visit ends early only for a note with the same address that is not due. Every other case, also a note that is missing, damaged or about another machine, goes the old way.
2. A machine that was given up is asked again as soon as its address changes, as before.
3. When a machine is due, the archive is read and checked before anything is requested. A damaged archive still stops the visit.
4. The saved time is calculated from the number of visits and the measured reading. It is not yet measured in use.

Tier 1. Runtime file: src/core/EvolutionArchive.ts, src/core/EvolutionArchiveSync.ts. Test file: tests/unit/evolution-archive.test.ts.

- **Harm removed.** Every 30 seconds the server looks at each other machine and asks: is it time to fetch news for the archive? To answer that it read the whole archive each time, and the server does nothing else while it reads.
- **Smallest change.** The question is answered from the small file that holds only the waiting times. The archive is read only when a machine is due.
- **Left out on purpose.** The 15 minutes, the fetching itself, how the archive is saved and checked, and what happens with a damaged file.
- **Over-block and under-block.** None known.
- **Failure.** If the small file is missing or damaged, the archive is read as today.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine asks for itself. What is exchanged between machines stays the same.
- **External surfaces.** Nothing new is shown.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that reads the archive, the file with the waiting times, and open changes at the same places.
- **Found:** the waiting times already stand in a small file of their own since an earlier change. Only this question still read the big one.
- **Differs:** no copy of the archive is kept in memory.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **The reviewer ran no tests, so is the repair proven?** The reading and the proof are two separate things here, and the reading does not claim to be the proof. The proof are the runs named in this record: the new test on the old code must fail because the archive is opened although nothing is due, and the same test with the repair must pass, together with every test that names the two files. The change is not published without both.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: A failure case is cleaned once per pass

- **Harm:** the server compares its list of failure cases with the other machines about every ten minutes. Before that it removes secrets from every case. A case can have many episodes, and the whole case was cleaned again for each of them. The server does nothing else during that time and reported stalls of several hundred milliseconds.
- **Smallest change:** the case is cleaned once per pass and used again for its own episodes.
- **Left out on purpose:** the cleaning of every single episode, the size limit, the order, the names and check sums of the entries, and the refusal of a damaged case.

### Summary of the change

prepareFailureSnapshot(record) validates and scrubs the parent once and returns a closure for its episodes; the reconciler seam uses it. failureSnapshotChunks keeps its signature and cleans raw input as before. Tier 1.

### Decision-point inventory

None added.

### 1. Over-block

None. The same cases are refused as before.

### 2. Under-block

None. Every episode is still cleaned separately.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that turns failure cases into entries for the comparison.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

No other open change touches these two files.

### 6. External surfaces

Nothing new is shown.

### 7. Multi-machine posture

What is sent to other machines stays the same, byte for byte.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The same result with half the work in the measured case. With a made-up store of 120 cases and 787 episodes one pass took 164.9 milliseconds before and 77.9 after (median of three). The output was the same byte for byte. How much is saved in use has not been measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no memory is added; the prepared case ends with its pass.

### Evidence pointers

tests/unit/failure-callout-replication.test.ts. With a made-up store of 120 cases and 787 episodes one pass took 164.9 milliseconds before and 77.9 after (median of three). The output was the same byte for byte. How much is saved in use has not been measured.

### Seen before

- **Searched:** every place that cleans or compares failure cases, and open changes at the same places.
- **Found:** the cleaned case is needed for an episode only because of its name.
- **Differs:** nothing is kept between two passes, so nothing can become stale.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Why about ten minutes and this size limit?** Both are older than this change and stay as they are. The change only removes work that was done several times within one comparison.
- **Is the gain measured in use?** Not yet, and the record says so. The server already writes a line with the time whenever reading this store takes long, so the effect can be read after the installation in the same place where the stall was found.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. It set the scope, so the independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. A raw record is always cleaned on the way in. The prepared form is a function that only the cleaning itself can create, so nobody can pass an uncleaned record by mistake.
2. Each episode is still cleaned by itself, with the same size limit.
3. Nothing is kept between two passes.
4. The new test compares the entries byte for byte with the old way and counts how often the case is really read.

Tier 1. Runtime file: src/core/FailureCalloutReplicatedStore.ts, src/core/ReplicatedStoreReconcilerWiring.ts. Test file: tests/unit/failure-callout-replication.test.ts.

- **Harm removed.** The server compares its list of failure cases with the other machines about every ten minutes. Before that it removes secrets from every case. A case can have many episodes, and the whole case was cleaned again for each of them. The server does nothing else during that time and reported stalls of several hundred milliseconds.
- **Smallest change.** The case is cleaned once per pass and used again for its own episodes.
- **Left out on purpose.** The cleaning of every single episode, the size limit, the order, the names and check sums of the entries, and the refusal of a damaged case.
- **Over-block and under-block.** None known.
- **Failure.** A damaged case is left out, an episode that is too large stops the pass, both as today.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** What is sent to other machines stays the same, byte for byte.
- **External surfaces.** Nothing new is shown.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that cleans or compares failure cases, and open changes at the same places.
- **Found:** the cleaned case is needed for an episode only because of its name.
- **Differs:** nothing is kept between two passes, so nothing can become stale.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Why about ten minutes and this size limit?** Both are older than this change and stay as they are. The change only removes work that was done several times within one comparison.
- **Is the gain measured in use?** Not yet, and the record says so. The server already writes a line with the time whenever reading this store takes long, so the effect can be read after the installation in the same place where the stall was found.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: One repeating fault does not push out the others

- **Harm:** the server keeps the last 100 faults in a file, and a job looks for patterns in it every four hours. One feature reported the same thing every few minutes and filled almost all places. Every other fault left the list after a few hours.
- **Smallest change:** when the list is full, the oldest entry of the most frequent feature leaves, no longer the oldest entry of all.
- **Left out on purpose:** the limit of 100, the form of the file, what is reported to people, the health view, and the job that reads the list.

### Summary of the change

DegradationReporter.persistToDisk evicts the oldest row of the feature with the most rows until 100 remain, instead of slice(-100). Tier 1.

### Decision-point inventory

The choice which entry leaves was "the oldest"; now it is "the oldest of the most frequent feature". It decides about a note, not about an action.

### 1. Over-block

A rare old fault can stay in the list for a long time. Each entry carries its time, and the job compares with its last report.

### 2. Under-block

A feature that reports under a different name each time could still push others out. None does that today.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that writes the list.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

No other open change touches this file.

### 6. External surfaces

Nothing new is shown. The list keeps more different faults.

### 7. Multi-machine posture

Each machine keeps its own list.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A loud fault now takes places only from itself. The file of a running server was counted: most entries belonged to one feature with three reasons in turn.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop beyond cutting the list to 100, and no new state.

### Evidence pointers

tests/unit/degradation-reporter.test.ts. The file of a running server was counted: most entries belonged to one feature with three reasons in turn.

### Seen before

- **Searched:** every place that writes or reads the file, and open changes at the same place.
- **Found:** two earlier repairs made one loud reporter quieter each. Today another one was loud.
- **Differs:** this repairs the list itself and not one more reporter. Three reports of the last two days describe the same fault.

### Constitution check

One completed run, 112 standards, three possible points. They are answered here; the code stays.

- **The reviewer ran no tests, so is the repair proven?** The reading does not claim to be the proof. The proof are the runs named in this record: four new tests must fail on the old code because the older fault is gone, and all of them must pass with the repair, together with every test that names this file. The change is not published without both.
- **Why exactly 100 entries?** The limit is older than this change and stays. This change only decides better which entry leaves.
- **Is something cut silently that a decision needs?** Entries were cut before as well, and worse: the rare ones went. Now only repeats of the most frequent cause go, and the pattern job still sees almost a hundred of them. Every entry carries its time.

One effect was named by the second reader: a rare fault now stays in the list for a long time, also one that is resolved. Whoever reads the list must look at the time and the resolved mark of an entry. The pattern job counts "since the last digest", so it goes by the time; its text does not mention the resolved mark.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session from the builder. It set the scope, shortened the code and wrote four of the five tests, so the independent reading is the one of Ladder Operations.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The newest entry always stays: it stands last, and at least one older entry of an equally frequent feature comes before it.
2. An entry that is changed later is found by feature and time as before and changes in its place.
3. An entry that already left the list and is resolved later is written again, as before; now it takes a place only from the most frequent feature.
4. The first merging idea was dropped, because the job that reads the list counts its entries.

Tier 1. Runtime file: src/monitoring/DegradationReporter.ts. Test file: tests/unit/degradation-reporter.test.ts.

- **Harm removed.** The server keeps the last 100 faults in a file, and a job looks for patterns in it every four hours. One feature reported the same thing every few minutes and filled almost all places. Every other fault left the list after a few hours.
- **Smallest change.** When the list is full, the oldest entry of the most frequent feature leaves, no longer the oldest entry of all.
- **Left out on purpose.** The limit of 100, the form of the file, what is reported to people, the health view, and the job that reads the list.
- **Over-block and under-block.** None known.
- **Failure.** If the file cannot be read or written, it is as today: the fault stays in memory.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own list.
- **External surfaces.** Nothing new is shown. The list keeps more different faults.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that writes or reads the file, and open changes at the same place.
- **Found:** two earlier repairs made one loud reporter quieter each. Today another one was loud.
- **Differs:** this repairs the list itself and not one more reporter. Three reports of the last two days describe the same fault.

### Constitution check

One completed run, 112 standards, three possible points. They are answered here; the code stays.

- **The reviewer ran no tests, so is the repair proven?** The reading does not claim to be the proof. The proof are the runs named in this record: four new tests must fail on the old code because the older fault is gone, and all of them must pass with the repair, together with every test that names this file. The change is not published without both.
- **Why exactly 100 entries?** The limit is older than this change and stays. This change only decides better which entry leaves.
- **Is something cut silently that a decision needs?** Entries were cut before as well, and worse: the rare ones went. Now only repeats of the most frequent cause go, and the pattern job still sees almost a hundred of them. Every entry carries its time.

One effect was named by the second reader: a rare fault now stays in the list for a long time, also one that is resolved. Whoever reads the list must look at the time and the resolved mark of an entry. The pattern job counts "since the last digest", so it goes by the time; its text does not mention the resolved mark.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.
