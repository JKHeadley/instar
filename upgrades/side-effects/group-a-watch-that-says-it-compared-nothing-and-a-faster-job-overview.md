# Side-Effects Review — Group: a watch that says it compared nothing, and a faster job overview

**Version / slug:** `group-a-watch-that-says-it-compared-nothing-and-a-faster-job-overview`

**Change class:** correction — corrects: observed: on 2026-12-23 and 2026-12-24 the watch that compares the machine keys of an agent read only its own machine in 720 of 720 checks, and its status did not say so; on 2026-12-24 one request for the overview of all scheduled jobs held an agent's server for 1.4 to 2.2 seconds, because it read a history of 187,078 runs once for each of 154 jobs — surface: the status of this watch in the list of safety checks; GET /jobs/history and the schedule page of the dashboard

1. **Harm, one per member:** An agent on several machines has a watch that compares every two minutes which keys the machines hold for each other. On 23 and 24 December 2026 it could read no other machine in 720 of 720 checks, so it compared nothing, and its status did not say so. Every request for the overview of all scheduled jobs read the whole run history once per job. On 24 December 2026, with 187,078 runs and 154 jobs, the server answered nothing else for 1.4 to 2.2 seconds each time.
2. **Smallest change:** the status of the watch adds one reason; the history is read once and its rows are sorted by job.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The status adds "compared with 0 of N other machines" when the last check read no other machine and the agent has others | group-a-watch-that-says-it-compared-nothing-and-a-faster-job-overview.md | upgrades/side-effects/a-watch-that-says-it-compared-nothing-and-a-faster-job-overview.eli16.md |
| One read for all jobs instead of one per job; the figures of each job with a name are the same | group-a-watch-that-says-it-compared-nothing-and-a-faster-job-overview.md | upgrades/side-effects/a-watch-that-says-it-compared-nothing-and-a-faster-job-overview.eli16.md |

The two members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only one of them exists.

## Decision points

- **Why together:** one test run serves both. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. One is the status of a watch; the other is a read for a page.
- **Which setting removes it?** None.

## Framework generality

Neither member has a branch on claude-code, codex-cli or gemini-cli. One counts the machines a check has read; the other groups rows of the run history.

## Side-effects questions

1. **Over-block:** nothing is blocked by either.
2. **Under-block:** a check that read some of the other machines is not marked. The first request for the overview after a start still reads the file from disk.
3. **Level of abstraction:** each change stands where the fact is already known: the watch counts the machines it read, and the history has its rows sorted.
4. **Signal vs authority:** no new authority. Both only report.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** the row of the watch in GET /guards carries two fields that other rows already use. GET /jobs/history answers in the same form.
7. **Multi-machine posture:** the watch is about agents on several machines, and each machine reports its own. The job overview is local to each machine, as before.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Self-action

unbounded-self-action: no loop, timer or retry is added.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** the history of the watch and how other watches report a check without a result; the history of the run history's file and earlier repairs of server stops (2026-12-24).
- **Differs:** see each member's section.

## Constitution check

Each change had its own run on 24 December 2026. Answers, with no change of direction:

- **Occam's Razor (watch):** the record now names the start, the end and the limit: nothing is said before the first completed check, the reason goes with the first check that reads another machine, and one number is remembered.
- **Judgment Within Floors (job overview):** the two row limits are the old ones, kept so that this change alters the time and not the figures.
- **Verify the State, Not Its Symbol (job overview):** the figures are the same for every job that has a name. The two exceptions stand in the member's record.
- **Always a Multi-Machine Entity (job overview):** where the history lives is not touched; each machine keeps the runs it started itself.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: The watch over machine keys says when it compared nothing

- **Harm:** an agent on several machines has a watch that compares every two minutes which keys the machines hold for each other. On 23 and 24 December 2026 it could read no other machine in 720 of 720 checks, so it compared nothing. Its status showed practice mode and a fresh check, and nothing about that.
- **Smallest change:** the status of the watch adds "compared with 0 of N other machines" when the last check read no other machine and the agent has others.
- **Left out on purpose:** the reason why the other machines cannot be read, live mode and every setting; that is a plan of its own.

### Summary of the change

The status of the key watch says when a check could compare nothing. Tier 1, two runtime files, about 15 lines.

### Decision-point inventory

One condition over counted facts, taken at the end of a check: it read fewer than two machines, and the agent has other active machines.

### 1. Over-block

Nothing is blocked. The status can say more, never less.

### 2. Under-block

A comparison with only some of the machines is not marked.

### 3. Level-of-abstraction fit

Simplest sound route: the watch already knows how many machines it read, and the list of safety checks already has the two fields for it. Start: nothing is said before the first completed check. End: the reason goes away with the first check that reads another machine. Limit: one number is remembered, nothing is retried or written.

### Framework generality

The change is framework-agnostic: it counts the machines a check has read and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The list of safety checks and what reads it. The finding itself, its notice and its log file are unchanged.

### 6. External surfaces

The row of this watch in GET /guards carries two more fields, which other rows already use.

### 7. Multi-machine posture

This is about agents on several machines. Each machine reports its own watch. An agent with one machine has nothing to compare and reports nothing new.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A watch that compared nothing no longer passes for one that found nothing.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/IdentityDivergenceMonitor.test.ts, tests/unit/guard-evidence-records-cmt1119.test.ts.

### Seen before

- **Searched:** the history of the watch, the other watches in the list of safety checks and how they report a check without a result.
- **Found:** two watches over work folders and the one over protected folders already say that a check ended without a result, in the same two fields. The number of machines read was already written to a log file, but not to the status.
- **Differs:** nothing new is invented; this watch now uses the same two fields.

### Constitution check

One run on this record, completed, one possible violation.

- **Occam's Razor, simplest robust route.** Answered above under "Level-of-abstraction fit", where the start, the end and the limit are now named: nothing is said before the first completed check, the reason goes away with the first check that reads another machine, and only one number is remembered. The change was not altered for this, only its description.

### Second-pass review

**Reviewer:** an independent reader, a separate Claude agent that did not write the change

**Verdict:** PASS on the code, by reading. It ran no test.

1. The reason reaches the list of safety checks in practice mode too; state, gap and notices stay as they are there. In live mode the state would be "blind" and raises no notice of its own.
2. Changed after the first reading: the status query read the list of machines from a file, which the rule for these queries does not allow. The number is now taken during the check and only remembered. The reader looked at this difference again.
3. An agent with one machine, the time before the first check and machines that were removed do not count as blind. Machines that are switched off do, which is true: nothing was compared.
4. The tests cover both sides, and the new one fails on the old source.

Tier 1. Runtime files: src/core/IdentityDivergenceMonitor.ts, src/commands/server.ts. Test files: tests/unit/IdentityDivergenceMonitor.test.ts, tests/unit/guard-evidence-records-cmt1119.test.ts.

- **Harm removed.** An agent on several machines has a watch that compares every two minutes which keys the machines hold for each other. On 23 and 24 December 2026 it could read no other machine in 720 of 720 checks, so it compared nothing. Its status showed practice mode and a fresh check, and nothing about that.
- **Smallest change.** The status of the watch adds "compared with 0 of N other machines" when the last check read no other machine and the agent has others.
- **Left out on purpose.** The reason why the other machines cannot be read, live mode and every setting; that is a plan of its own.
- **Over-block.** Nothing is blocked. If all other machines are switched off, the status says that nothing was compared, which is then true as well. In live mode a state that changes often, for example with computers that sleep, could be reported as unsteady by the check that looks after these states.
- **Under-block.** A check that reached one of four other machines counts as a comparison, and so does a machine that answers with an empty list. The log file of the watch still names the machines it read.
- **What the operator sees.** The word of the state does not change today: in practice mode it stays "practice mode", and only the reason beside it is new. It is no alarm and opens no card. In live mode the state would become "blind", as for the other watches that use these fields.
- **Layer and authority.** The watch only reports. It decides nothing and holds nothing back. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about agents on several machines. Each machine reports its own watch. An agent with one machine has nothing to compare and reports nothing new.
- **External surfaces.** The row of this watch in GET /guards carries two more fields, which other rows already use.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the watch, the other watches in the list of safety checks and how they report a check without a result.
- **Found:** two watches over work folders and the one over protected folders already say that a check ended without a result, in the same two fields. The number of machines read was already written to a log file, but not to the status.
- **Differs:** nothing new is invented; this watch now uses the same two fields.

### Constitution check

One run on this record, completed, one possible violation.

- **Occam's Razor, simplest robust route.** Answered above under "Level-of-abstraction fit", where the start, the end and the limit are now named: nothing is said before the first completed check, the reason goes away with the first check that reads another machine, and only one number is remembered. The change was not altered for this, only its description.

### Framework generality

The change is framework-agnostic: it counts the machines a check has read and has no branch on claude-code, codex-cli or gemini-cli.

## Member: The overview of all jobs reads the run history once

- **Harm:** every request for the overview of all scheduled jobs read the whole run history once per job. On 24 December 2026, with 187,078 runs and 154 jobs, the server answered nothing else for 1.4 to 2.2 seconds each time; its own log holds two such stops from that day.
- **Smallest change:** the history is read once and its rows are sorted by job. The figures of each job are computed by the same lines as before. On a copy of that history the time fell from between 0.9 and 1.9 seconds to between 0.09 and 0.16.
- **Left out on purpose:** the page for one job, the size of the history file and how long it is kept.

### Summary of the change

The overview of all jobs reads the run history once instead of once per job. Tier 1, one runtime file, about 12 lines.

### Decision-point inventory

None. Rows are grouped by job name and counted by the same lines as before.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

The first request after a start still reads the file from disk.

### 3. Level-of-abstraction fit

Simplest sound route: the rows are already read and sorted in one place; they are now also grouped there. Start: a request for the overview. End: the answer. Limit: the two row limits stay as they were, and nothing is remembered between requests, so nothing can go stale.

### Framework generality

The change is framework-agnostic: it groups rows of the run history and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The page for one job uses the same counting lines. No other part of the program asks for the overview.

### 6. External surfaces

GET /jobs/history answers in the same form with the same figures, sooner.

### 7. Multi-machine posture

Machine-local by design: each machine answers from its own run history, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The same figures, without stopping the server for seconds.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/JobRunHistory-dedupe-once.test.ts, and the times measured on a copy of a real history.

### Seen before

- **Searched:** the history of this file, open changes that touch it, and the notes of earlier repairs of server stops.
- **Found:** three earlier repairs made a single read cheaper: rows are kept in memory, repeated rows are removed once per change, and the sort compares plainly. None of them looked at how often the overview reads.
- **Differs:** this change makes one read out of one per job.

### Constitution check

One run on this record, completed, three possible findings.

- **Judgment Within Floors, two fixed row limits.** The limits are not new. The page for one job counts at most 10,000 runs, and the overview lists jobs from the newest 100,000 rows. They are kept so that this change alters the time and not the figures. Whether they are the right limits is a question of its own; no harm from them has been counted.
- **Verify the State, Not Its Symbol, "identical figures".** Right in the wording. The figures are identical for every job that has a name. The two exceptions stand in the record under "Two small differences"; the history that was measured holds no row of that kind.
- **Always a Multi-Machine Entity.** This change does not touch where the history lives. Each machine keeps the runs it started itself, because only it can say how they ended, and the views over all machines are other requests that already exist. Nothing about that is altered here.

### Second-pass review

**Reviewer:** an independent reader, a separate Claude agent that did not write the change

**Verdict:** the source PASS; the new test was sent back once and changed. The reader ran no test suite, it replayed old and new source side by side with a frozen clock.

1. Old and new gave identical figures on 300 random histories with six time windows each, on a history of 100,005 rows that crosses both limits, and on a copy of a real history for all time, one day and one week.
2. Sent back: one row of the new test lay exactly on the ten hour limit, so 11 of 150 starts would have failed. The rows now lie half an hour away from it.
3. A row without a job name used to get the figures of all jobs together. It now gets its own. The real history has no such row.
4. The time limit is now taken once for all jobs instead of once per job.

Ladder Operations read the source as a second non-author: PASS, no change wanted.

Tier 1. Runtime file: src/scheduler/JobRunHistory.ts. Test file: tests/unit/JobRunHistory-dedupe-once.test.ts.

- **Harm removed.** Every request for the overview of all scheduled jobs read the whole run history once per job. On 24 December 2026, with 187,078 runs and 154 jobs, the server answered nothing else for 1.4 to 2.2 seconds each time; its own log holds two such stops from that day.
- **Smallest change.** The history is read once and its rows are sorted by job. The figures of each job are computed by the same lines as before. On a copy of that history the time fell from between 0.9 and 1.9 seconds to between 0.09 and 0.16.
- **Left out on purpose.** The page for one job, the size of the history file and how long it is kept.
- **Over-block.** Nothing is blocked.
- **Under-block.** The first request after a start still reads the file from disk, about half a second for a file of 120 MB.
- **Two small differences.** The time limit of a window is taken once for all jobs instead of once per job. A row without a job name now gets its own figures; before, it got those of all jobs together.
- **Limits kept.** At most 10,000 runs count per job, and only jobs with a run among the newest 100,000 rows are listed, both as before.
- **Layer and authority.** A read for a page. It decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: each machine answers from its own run history, as before.
- **External surfaces.** The answer of GET /jobs/history has the same form and the same figures.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of this file, open changes that touch it, and the notes of earlier repairs of server stops.
- **Found:** three earlier repairs made a single read cheaper: rows are kept in memory, repeated rows are removed once per change, and the sort compares plainly. None of them looked at how often the overview reads.
- **Differs:** this change makes one read out of one per job.

### Constitution check

One run on this record, completed, three possible findings.

- **Judgment Within Floors, two fixed row limits.** The limits are not new. The page for one job counts at most 10,000 runs, and the overview lists jobs from the newest 100,000 rows. They are kept so that this change alters the time and not the figures. Whether they are the right limits is a question of its own; no harm from them has been counted.
- **Verify the State, Not Its Symbol, "identical figures".** Right in the wording. The figures are identical for every job that has a name. The two exceptions stand in the record under "Two small differences"; the history that was measured holds no row of that kind.
- **Always a Multi-Machine Entity.** This change does not touch where the history lives. Each machine keeps the runs it started itself, because only it can say how they ended, and the views over all machines are other requests that already exist. Nothing about that is altered here.

### Framework generality

The change is framework-agnostic: it groups rows of the run history and has no branch on claude-code, codex-cli or gemini-cli.
