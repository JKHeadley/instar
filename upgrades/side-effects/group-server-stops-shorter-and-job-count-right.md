# Side-Effects Review — Group: shorter server stops, and the right number of jobs

**Version / slug:** `group-server-stops-shorter-and-job-count-right`

**Change class:** correction — corrects: observed: on 2026-12-24 the page about the quality of decisions held a server for 2.3 to 3.0 seconds, the check of the scheduler expected 115 jobs where 208 were loaded and advised a restart, and the background reading of 20,308 episode files was given up after two minutes, so that a later search held everything for 4.4 and 5.2 seconds — surface: GET /decision-quality; scheduler health in the system review; GET /context/working-memory

1. **Harm, one per member:** (1) a request for the page about the quality of decisions can hold the server for more than two seconds; the log of one server names it in four stops on 24 December 2026, of 2.3 to 3.4 seconds. (2) on 24 December 2026 one server had 208 loaded jobs, but the health check expected 115, reported a fault and advised a restart. (3) on 24 December 2026 one server with 20,308 episodes gave up the background reading of them after two minutes at both of its starts, and a later search then read the rest while everything else waited, for 4.4 and 5.2 seconds.
2. **Smallest change:** the page asks whether a place made any model calls, or as many as the limit, and stops counting there, and two questions start from the shorter table; the check of the scheduler uses the scheduler's own loader when separate schedule files exist; the two minutes for the background reading count from the last file read.
3. **Left out:** the pages that really show the complete overview and how long records are kept; scheduling and the running of jobs; three shorter waits of the same day, which probably have another cause, and the order and speed of the reading. Nothing was added for the grouping.

**Price:** until the background reading is done, about four minutes instead of two on the server that was measured (an estimate), a search answers from the episodes read so far. The episodes of the last day are always complete.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The page asks for a number of model calls only where it matters and only up to the limit | group-server-stops-shorter-and-job-count-right.md | upgrades/side-effects/server-stops-shorter-and-job-count-right.eli16.md |
| The check reads the jobs with the scheduler's own loader | group-server-stops-shorter-and-job-count-right.md | upgrades/side-effects/server-stops-shorter-and-job-count-right.eli16.md |
| The two minutes count from the last file read | group-server-stops-shorter-and-job-count-right.md | upgrades/side-effects/server-stops-shorter-and-job-count-right.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one test run serves all. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. The page reads the record of model calls, the check reads the list of jobs, and the background reading reads episode files.
- **Which setting removes it?** None.

## Framework generality

All three read the agent's own records, whatever program made the model call, and have no branch on claude-code, codex-cli or gemini-cli.

## Side-effects questions

1. **Over-block:** nothing is blocked. One false fault report goes away.
2. **Under-block:** a job that is really missing is still reported. A background reading that hangs still ends after two minutes.
3. **Level of abstraction:** each change stands in the place that asks the question already.
4. **Signal vs authority:** no new authority.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** the page answers in the same form and sooner; the check of the scheduler no longer advises a restart when all jobs are loaded; no route, setting or stored format changes.
7. **Multi-machine posture:** each machine reads its own records, as before.
8. **Rollback cost:** revert the commit, or one member's files. Nothing stored has to be repaired.

## Self-action

unbounded-self-action: no loop, retry or new timer is added. One existing timer is set again after each file read and ends with the last file.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** the history of the changed files, by each member's author (2026-12-24).
- **Differs:** see each member's section.

## Constitution check

Each change was checked on its own on 24 December 2026. Answers:

- **Bug-Fix Evidence Bar (quality of decisions, number of jobs):** the time of the whole page is an estimate, and the right count on a running server is not yet seen; both are to be read after the next installation.
- **Claims Carry Their Evidence (quality of decisions):** the log shows four requests on one server, so the text says that a request can hold the server, not that every one does.
- **Verify the State, Not Its Symbol (quality of decisions, number of jobs):** one exception to unchanged answers, an absurdly high limit, is named; the job test also compares the names of the expected jobs.
- **The Person Decides (number of jobs):** the blanket advice to restart is gone.
- **Judgment Within Floors (old episodes):** the two minutes are not new; they now end only a reading that hangs.
- **Never Silently Cut the Data a Decision Depends On (old episodes):** right as a description, and named above as the price.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: The page about the quality of decisions asks only for what it shows

- **Harm:** a request for the page about the quality of decisions can hold the server for more than two seconds. The log of one server names this page in four stops on 24 December 2026, of 2.3 to 3.4 seconds; its record holds 1,181,751 model calls, 179,146 decisions and 23,452 judgments.
- **Smallest change:** the page needs to know for some places in the program only whether they made any model calls, or at least twenty. It now asks exactly that, and stops counting at the limit. Two further questions start from the 23,452 judgments instead of the 179,146 decisions. On that record, read only, the parts it replaces took 1.6 to 2.0 seconds and the new question 2 thousandths; the two others fell from 303 to 121 and from 279 to 154 thousandths. The whole page should then take about 0.45 seconds; that is calculated, not measured.
- **Left out on purpose:** the pages that really show the complete overview, how long records are kept, and the function for the overview itself, which now only tests still call directly.

### Summary of the change

The page asks for the number of model calls of a place only where the answer matters and only up to the limit. Two questions about judged decisions start from the shorter table. Tier 1, two runtime files, about 20 lines.

### Decision-point inventory

None changed. The two flags follow the same rules with the same limits.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

The page still reads the decisions of the window, so its time grows with them.

### 3. Level-of-abstraction fit

Simplest sound route: ask the record the question the page has, instead of keeping a prepared answer. Start: a request for the page. End: the answer. Limit: each place is counted only up to the limit in the settings, and nothing is remembered between requests, so nothing can go stale.

### Framework generality

The change is framework-agnostic: it reads the same records whatever program made the model call and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Only this page uses the three questions that changed. The summary page of the same record keeps its own way of reading.

### 6. External surfaces

GET /decision-quality answers in the same form with the same content, sooner.

### 7. Multi-machine posture

Machine-local by design: each machine answers from its own record, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The same page from a small part of the reading. The parts were measured on a real record; the time of the whole page is an estimate and is to be read on the running server after the next installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/integration/decision-quality-routes.test.ts, and the times measured read only on a real record.

### Seen before

- **Searched:** the history of the two files, open changes that touch them, and the notes of earlier repairs of server stops.
- **Found:** earlier repairs made the summary page of the same record cheaper by leaving out one of its reads. None looked at this page.
- **Differs:** this change removes a read whose result was almost entirely thrown away.

### Constitution check

One run on this record, completed, three possible findings.

- **Bug-Fix Evidence Bar.** Right. The conclusion read as if the whole page had been timed. It now says that the parts were measured and the whole is an estimate, to be read on the running server after the next installation.
- **Claims Carry Their Evidence and Its Limits, "every request".** Right. The log shows four requests on one server. The record now says that a request can hold the server, not that every one does.
- **Verify the State, Not Its Symbol, unchanged answers.** Right. The one exception, a limit above 9 times 10 to the power of 18, stood only in the member record. It now stands beside the claim as well.

### Second-pass review

**Reviewer:** an independent reader, a separate Claude agent that did not write the change

**Verdict:** PASS. The reader ran no test suite. It ran the old and the new questions side by side on made-up databases with Node's own SQLite, not with the library the agent uses.

1. On 400 random databases both rewritten questions gave the same rows in the same order, also with odd grades and with missing decision numbers. The two flags came out the same at limits of 0.5, 1, 1.5, 20 and 2 to the power of 53.
2. One exception, left as it is: a limit above 9 times 10 to the power of 18 in the settings now gives an error instead of "never flagged". The normal value is 20.
3. If only another part of the former overview failed to read, the page used to answer with an error and now answers. If the whole record is closed it answers with an error, as before.
4. The new test checks the flags and that the overview is not built. The two rewritten questions are checked by the older cases and by the comparison above, not by a case of their own.
5. The question for unjudged decisions over all time is not always faster on made-up data; for the usual window it fell from 44 to 101 milliseconds to 0.5.

Ladder Operations read the source as a second non-author: PASS. It asked that the record names both amounts, judgments and decisions, and the time before and after; both are there.

Tier 1. Runtime files: src/monitoring/FeatureMetricsLedger.ts, src/server/routes.ts. Test file: tests/integration/decision-quality-routes.test.ts.

- **Harm removed.** A request for the page about the quality of decisions can hold the server for more than two seconds. The log of one server names this page in four stops on 24 December 2026, of 2.3 to 3.4 seconds; its record holds 1,181,751 model calls, 179,146 decisions and 23,452 judgments.
- **Smallest change.** The page needs to know for some places in the program only whether they made any model calls, or at least twenty. It now asks exactly that, and stops counting at the limit. Two further questions start from the 23,452 judgments instead of the 179,146 decisions. On that record, read only, the parts it replaces took 1.6 to 2.0 seconds and the new question 2 thousandths; the two others fell from 303 to 121 and from 279 to 154 thousandths. The whole page should then take about 0.45 seconds; that is calculated, not measured.
- **Left out on purpose.** The pages that really show the complete overview, how long records are kept, and the function for the overview itself, which now only tests still call directly.
- **Over-block.** Nothing is blocked.
- **Under-block.** The page still reads the decisions of the window. On a much longer record it will slow down again, far later than before.
- **Two small differences.** A limit above 9 times 10 to the power of 18 in the settings gives an error; the normal value is 20. If only another part of the former overview cannot be read, the page now answers instead of failing.
- **Layer and authority.** A read for a page. It decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: each machine answers from its own record, as before.
- **External surfaces.** GET /decision-quality answers in the same form with the same content.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the two files, open changes that touch them, and the notes of earlier repairs of server stops.
- **Found:** earlier repairs made the summary page of the same record cheaper by leaving out one of its reads. None looked at this page.
- **Differs:** this change removes a read whose result was almost entirely thrown away.

### Constitution check

One run on this record, completed, three possible findings.

- **Bug-Fix Evidence Bar.** Right. The conclusion read as if the whole page had been timed. It now says that the parts were measured and the whole is an estimate, to be read on the running server after the next installation.
- **Claims Carry Their Evidence and Its Limits, "every request".** Right. The log shows four requests on one server. The record now says that a request can hold the server, not that every one does.
- **Verify the State, Not Its Symbol, unchanged answers.** Right. The one exception, a limit above 9 times 10 to the power of 18, stood only in the member record. It now stands beside the claim as well.

### Framework generality

The change is framework-agnostic: it reads the same records whatever program made the model call and has no branch on claude-code, codex-cli or gemini-cli.

## Member: The check of the scheduler counts all jobs

- Harm was one false failure with restart advice on the observed server.
- The smallest repair uses the scheduler loader when separate schedules exist and counts a retained job only when the scheduler still has it.
- This leaves scheduling, job execution, startup, routes and all other probes unchanged.

### Review

- Over-blocking. The probe reports a result. It has no authority to restart or stop a job.
- Under-reporting. A missing job still produces a mismatch. Counts cannot identify a substitution of one job for another. Invalid JSON now reaches the error report instead of silently passing.
- Layer. The scheduler owns the merge rules. Only the probe compares the resulting count with the running scheduler.
- Authority. The signal remains advisory. See docs/signal-vs-authority.md.
- Observability. The count difference names the combined source. The original wording stays for a matching legacy file.
- Interactions. A failed body read can leave the last validated version running. A restart could lose it. The comparison includes that version when present. The extra synchronous read occurs at review time, normally at startup and every six hours. The loader runs quietly.
- External effects. No external calls or writes. A broken jobs.json now reports a read failure.
- Multiple machines. Each compares only its own jobs. Nothing is copied between machines.
- Migration and rollback. The update replaces the probe. Reverting restores the previous comparison without changing stored jobs.

### Seen before

The fixture tests/fixtures/feedback-drain-live-shapes.json records repeat reports for instar.scheduler.loaded. JobScheduler.refreshJobs already uses loadJobsDetailed and keeps validated text for a missing body. This correction follows that behavior in the health report.

### Constitution check

The December 24 check covered 112 standards. Operations reviewed the retained job behavior independently. The advisory raised three points.

- Verify the State, Not Its Symbol. The success text now specifically describes a count. The test also checks the three expected job names by slug, then simulates a missing job and a body read failure. A retained job counts only if present in memory. An unreadable job absent from both lists is a loader issue outside this count check.
- The Person Decides. The final wording removes blanket restart advice. A separate mismatch can coexist with a retained job whose source needs restoration before a reload.
- Bug-fix evidence. The reported failure was seen on the Studio. The regression case uses the real merge logic in a temporary directory. Verification on a running updated server still requires a fresh system review after installation. The overall health status may reflect other failures.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The reading of old episodes after a restart is finished

- **Harm:** after a start the server reads all old episodes in the background, so that no search has to wait for them, but it gave up after a fixed two minutes. On 24 December 2026 one server with 20,308 episodes gave up at both of its starts, and a later search then read the rest while everything else waited: 4.4 and 5.2 seconds.
- **Smallest change:** the two minutes count from the last file read, not from the start. Reading that makes progress is finished; reading that hangs is still given up after two minutes.
- **Left out on purpose:** three shorter waits of the same day, 1.0 to 2.6 seconds, which had no search word and probably have another cause; and any change of the order or the speed of the reading.

### Summary of the change

The existing timer of the background reading is set again after every file read. Tier 1, one runtime file, three lines of code.

### Decision-point inventory

One, unchanged in kind: when to give up the background reading. It now asks how long nothing was read, not how long it has been running.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

A search during the reading answers from the episodes read so far, for about four minutes on the server above instead of two. That time is an estimate.

### 3. Level-of-abstraction fit

Simplest sound route: the same timer, set again when a file was read. Start: the server's start. End: the last file. Limit: two minutes without a file. A larger fixed number was not chosen, because a longer history would pass it again.

### Framework generality

The change is framework-agnostic: it reads files of the agent and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

If a hanging file answers after the reading was given up, the timer is set once more, finds that and does nothing.

### 6. External surfaces

None changed. The line in the log about giving up appears only when nothing was read for two minutes.

### 7. Multi-machine posture

Machine-local by design: each machine reads its own episodes, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A long background reading is finished instead of being left to the next search. Whether the two long stops are gone is to be read in the log after the next installation.

### Class-Closure Declaration

`unbounded-self-action`: bounded. One pass over a fixed number of files, no repetition, and a stop after two minutes without a file.

### Evidence pointers

tests/unit/episodic-memory-index-warmup.test.ts, and the log lines of 24 December 2026.

### Seen before

- **Searched:** the history of this file, open changes that touch it, and the notes of earlier repairs of server stops.
- **Found:** the background reading was built after a stop of 20.9 seconds on 12 December 2026. Its limit of two minutes was chosen so that a hanging read cannot switch it on for ever.
- **Differs:** the limit stays for that case. It no longer ends a reading that is simply long.

### Constitution check

One run on this record, completed, two possible findings.

- **Judgment Within Floors, why two minutes.** The two minutes are not new. Before, they ended any reading that took longer, which is the defect. Now they end one only when no file came for two minutes. One such file has 1,262 bytes on average and 2,364 at most; two minutes for it is not slow reading. If it did happen, the agent falls back to reading at the next search, as today, and says so in its log.
- **Never Silently Cut the Data a Decision Depends On.** Right as a description, and named as the price in the record. A search during the reading already answered from the episodes read so far, without saying so; this change makes that time longer, about four minutes instead of two on the server that was measured. The episodes of the last day are always complete. Telling the reader of the search about it would change the answer's form; that is a change of its own, and no harm from it has been counted.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 24 December 2026 at 10:10 Pacific. It did not run the type check; that belongs to the focused run.

1. A read that hangs for good is still given up after two minutes. If it comes back later, the timer is set once more, finds the pass already given up and does nothing; the end clears it.
2. The versions with and without the repair differ only in the source file. All tests that name the class are in the list.
3. It asked that the record names the price, answers from only part of the episodes for as long as the reading lasts, and the expected duration. Both are there.

Tier 1. Runtime file: src/memory/EpisodicMemory.ts. Test file: tests/unit/episodic-memory-index-warmup.test.ts.

- **Harm removed.** After a start the server reads all old episodes in the background, so that no search has to wait for them, but it gave up after a fixed two minutes. On 24 December 2026 one server with 20,308 episodes gave up at both of its starts, and a later search then read the rest while everything else waited: 4.4 and 5.2 seconds.
- **Smallest change.** The two minutes count from the last file read, not from the start. Reading that makes progress is finished; reading that hangs is still given up after two minutes.
- **Left out on purpose.** Three shorter waits of the same day, 1.0 to 2.6 seconds, which had no search word and probably have another cause; and any change of the order or the speed of the reading.
- **Over-block.** Nothing is blocked.
- **Under-block, the price.** While the background reading runs, a search answers from the episodes read so far and does not say so. That ended after two minutes at the latest; now it lasts as long as the reading. On the server above that is about four minutes. This is an estimate: about half of the files were left after two minutes, judged by the length of the two stops and 0.48 thousandths of a second per file. Episodes of the last day are found at once, as before.
- **Limit.** The reading ends with the last file. A file that never answers ends it after two minutes, as before.
- **Layer and authority.** Reading for a search. It decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: each machine reads its own episodes, as before.
- **External surfaces.** None changed.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of this file, open changes that touch it, and the notes of earlier repairs of server stops.
- **Found:** the background reading was built after a stop of 20.9 seconds on 12 December 2026. Its limit of two minutes was chosen so that a hanging read cannot switch it on for ever.
- **Differs:** the limit stays for that case. It no longer ends a reading that is simply long.

### Constitution check

One run on this record, completed, two possible findings.

- **Judgment Within Floors, why two minutes.** The two minutes are not new. Before, they ended any reading that took longer, which is the defect. Now they end one only when no file came for two minutes. One such file has 1,262 bytes on average and 2,364 at most; two minutes for it is not slow reading. If it did happen, the agent falls back to reading at the next search, as today, and says so in its log.
- **Never Silently Cut the Data a Decision Depends On.** Right as a description, and named as the price in the record. A search during the reading already answered from the episodes read so far, without saying so; this change makes that time longer, about four minutes instead of two on the server that was measured. The episodes of the last day are always complete. Telling the reader of the search about it would change the answer's form; that is a change of its own, and no harm from it has been counted.

### Framework generality

The change is framework-agnostic: it reads files of the agent and has no branch on claude-code, codex-cli or gemini-cli.
