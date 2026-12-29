# Side-Effects Review — Group: a job with one date survives a restart, and a short stall no longer turns a test red

**Version / slug:** `group-one-off-job-survives-restart-steadier-test-servers`

**Change class:** correction — corrects: observed: on 28 December 2026 three one-off jobs whose time came shortly before a restart never ran, and nobody was told — surface: scheduled jobs

1. **Harm, one per member:** (1) A job with one date was lost when the server stopped while the job was due or waited for a free place. Seen three times on 28 December 2026. (2) One case turned a joined test run red beside a change that has nothing to do with it, in 1 of 35 kept runs. The landing of that change waited until the file had passed five more times.
2. **Smallest change:** (1) After a start the scheduler also looks at jobs with one date. If the date passed and the job has not run since, it runs once and is told how late it is. LIVE: on with the installation. (2) Two test harnesses start their small web servers so that these no longer close an idle connection by themselves. LIVE: in the tests, from the landing on.
3. **Left out:** (1) A waiting list that is written to disk, a notice for long waits, and a limit of age. (2) The program itself, which reads the status of a machine again in its next round, and other tests with small web servers, of which no such failure was seen.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A job that was meant to run once runs after a start when a restart made it miss its time | group-one-off-job-survives-restart-steadier-test-servers.md | upgrades/side-effects/one-off-job-survives-restart-steadier-test-servers.eli16.md |
| The test servers of two harnesses keep idle connections open | group-one-off-job-survives-restart-steadier-test-servers.md | upgrades/side-effects/one-off-job-survives-restart-steadier-test-servers.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one runs a one-off job after a restart that made it miss its time, and one keeps the connections of two test servers open, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the jobs a revert does. For the test servers a revert does.

## Side-effects questions

1. **Over-block:** A job whose work somebody did by hand in the meantime runs all the same; it is asked to look first whether the work is done. None. Every case expects what it expected before.
2. **Under-block:** A job lost by a stop is found only at the next start of the scheduler, not earlier. A machine that stands still for longer than a time limit of the program itself can still turn a case red.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A job runs with the rights it had; whether late work still makes sense is left to the job. No decision is touched. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A run writes its time, so a second restart does not repeat it. Jobs that are switched off, and jobs of another machine, never reach this look. When a case ends, the harness closes its servers as before, and that also closes idle connections.
6. **External surfaces:** The result of a one-off job comes after a restart instead of never; Nothing outside the tests.
7. **Multi-machine posture:** Each machine looks at the jobs it runs itself. Nothing is stored or shared between machines.
8. **Rollback cost:** revert the commit, or one member's files. A job with one date is passed over again after a start; nothing stored changes. A short stall can turn a test red again.

## Framework generality

The scheduler belongs to the server, whatever engine runs the job. Only tests change.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The job with one date, on 28 December 2026: exactly the four planned cases fail without the change, and all pass with it.
- The test servers, on 28 December 2026: exactly the five planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

No page changes. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. One more kind of job is caught up after a start, at most once for each date. Nothing repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The look after a start passed over every job without a next time. The test servers closed an idle connection after some seconds.

## Constitution check

Checked for each change between 26 and 28 December 2026 (two runs for the job with one date; one run for the test servers), every run completed; every point is answered in the member's record: Two completed runs for the job with one date on 28 December 2026, 113 standards, three remarks that changed the code and four on the final text, all are answered in its record, One completed run for the test servers on 28 December 2026, without a remark.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A job with one date survives a restart

### Three questions

1. **Harm removed, and how often:** a job with one date is lost when the server stops while the job is due or waits for a free place. Seen three times on 28 December 2026: due at 09:45, 10:00 and 10:00, restart at 10:03, never run. It came out four hours later, in an audit.
2. **Smallest change:** after a start the scheduler already looks for jobs that missed their time, but it passed over every job without a next time, and a one-off has none. Now such a job is judged by its one date: if that passed and the job has not run since, it runs at once and is told how late it is.
3. **Left out on purpose:** a waiting list that is written to disk, a notice for long waits, and a limit of age: after a weekend with the computer off the job itself can judge best whether it is still wanted.

### What is known and what is inferred

- Known: a one-off that had started and was cut off by the restart counts as run and is not repeated, as before. Its cut-off run is closed in the run record by the existing repair for that.
- Known: a one-off that was run by hand before its date still runs for its date.
- Known: if the job was entered only after its date, or while the server was off and its date passed before the start, it does not run.
- Known: when another machine has just taken over the jobs, the job's own catch-up policy decides, and its default is to ask. This is the one case where a one-off still waits for somebody.
- Known: the first start with this change also runs older one-offs that were lost before and are still switched on.

### What changes

- `src/scheduler/JobScheduler.ts`, the look for missed jobs after a start: a job without a next time is judged by its one date.
- `src/scheduler/JobScheduler.ts`, the start of a job session: a one-off that starts two or more minutes late begins with one sentence that says so.
- `tests/unit/job-scheduler-never-run-future-job.test.ts`: six cases for the look, three for the sentence.

### 1. Over-block

A one-off whose work somebody did by hand in the meantime runs all the same. For that the job now reads first: "You are <n> minutes late; look first whether this has already been done or is no longer right."

### 2. Under-block

A one-off lost by a stop is found only at the next start of the scheduler, not earlier.

### 3. Level-of-abstraction fit

In the one look that already makes up for missed jobs after a start; daily and weekly jobs have been caught up there all along.

### 4. Signal vs authority compliance

No permission is touched. A job runs with the rights it had.

### 4b. Judgment-point check

None in the scheduler: a date and a run time. Whether late work still makes sense is left to the job itself, which is told how late it is.

### 5. Interactions

Exactly once: a run writes its time, so a second restart does not repeat it; if the job was again only waiting, it is caught up again. Switched-off jobs and jobs of another machine never reach this look. When another machine has just taken over, the catch-up policy of the job decides, as for every other job.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

A one-time reminder arrives, a little late, instead of never.

### Self-action
one more kind of job is caught up after a start, at most once for each date, by the existing catch-up with its order by priority.

### Simplest robust route
simplestRobustRoute: Required outcome: a one-off that was switched on runs once. Failure prevented: it disappears without a word. Guard: without the change the loss cases fail; the cases for a job that ran, one that is still ahead and one entered late hold the other side.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine looks at the jobs it runs itself. Reason: machine-local, since the look follows the start of that machine's scheduler; the run record it reads is the one the scheduler writes.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the scheduler, its loader, the merged changes of the last days in the same file, and the specs on catch-up
- **Found:** the catch-up after a start for repeating jobs, the wait until the server is ready, and the closing of cut-off runs
- **Differs:** none of them looks at a job that has only one date

### Constitution check

The constitution check has run once, on 28 December 2026 at 14:29, on the first text: 113 rules, three remarks. All three were right and changed the code.
- A limit of 24 hours would have dropped a job that is still wanted after a longer outage. The limit is gone; the job is told how late it is and judges itself.
- The sentence came only from ten minutes on, a number without a reason. It now comes from two minutes on, since an ordinary start falls within the first minute.
- Older one-offs would still have been lost without a word. With the limit gone they run.

It was run again at 14:45 on the final text: 113 rules, four remarks.
- Two minutes before the sentence appears: stays. A job that is a minute late is an ordinary start, and a sentence about lateness there would only mislead.
- The catch-up policy after a change of machine asks by default: true, older than this change and the same for every job. It is not touched here.
- The date on which a job was first seen: right in one corner. A job entered while the server is off, with its time passing before the start, does not run. It is now named under what is known.
- Exactly once across machines: the run record belongs to one machine. After a change of machine the policy of the job decides, so nothing here starts a job another machine may have run.

### Second-pass review

**Reviewer:** No Security Stalls (non-author) read the whole difference, its callers and the run records of all our machines at d586c41a96e5418b702f04eda3332c36dd266adf: CODE PASS, confirmed again for the smaller form after the constitution check. The head built here, f3a9331b0c4b61ee659be25e0edb0b62879badb7, is the same difference on the newest base (equal patch id). Condition: green tests and types on this change.

## Member: A short stall no longer turns a test red

### Three questions

1. **Harm removed, and how often:** on 28 December 2026 one case turned a joined test run red beside a change that has nothing to do with it, in 1 of the 35 kept runs of this test file. The landing of that change had to wait until the file had passed five more times.
2. **Smallest change:** the two test harnesses start their small web servers with `keepAliveTimeout: 0`, so the servers no longer close an idle connection by themselves. One setting in two files. No case less, no check weaker, no time limit longer.
3. **Left out on purpose:** the program itself. It reads the status of a machine again in its next round, so one lost reading costs little there. Also other tests with small web servers of their own, of which no such failure was seen.

### What is known and what is inferred

- The kept record of the red run does not name the lost reading. The same picture appears when the test is stopped for eight seconds on purpose at one place: the first run is accepted after about eight seconds, the second never starts. That it was the same connection on that day is likely, not shown.
- A stall of more than ten seconds inside a single reading still loses that reading, because the program ends it after ten seconds. That limit is meant to be there.

### What changes

- `tests/helpers/orderedPeerHarness.ts` and `tests/helpers/pairCreditHarness.ts`: the servers that play the test machines keep an idle connection open until the case ends.

### 1. Over-block

None. Every case expects what it expected before.

### 2. Under-block

A machine that stands still for longer than a time limit of the program itself can still turn a case red.

### 3. Level-of-abstraction fit

In the two harnesses that start the servers. A longer wait or more tries in the cases would not have helped: after one lost reading the second run is not offered again.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

When a case ends, the harness closes its servers as before, and that also closes idle connections.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: the cases fail only when the program hands out runs wrongly. Tried first and dropped: a repeated start, because a lost start was not the cause. Failure prevented: a red run beside a change that has nothing to do with it. Guard: the setting in the two harnesses.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the failing case, the harness it stands on, and the way the program reads the status of another machine
- **Found:** the server closes an idle connection after five seconds; the next reading on it ends with a reset
- **Differs:** the second harness starts its server in the same way, so it gets the same setting.

### Constitution check

One run on 28 December 2026 checked this text against every rule and had no remark.

### Second-pass review

**Reviewer:** Claude Builder Three (non-author), code read before the seal: PASS on 28 December 2026. No product code, no case less, no limit changed. Asked whether a case could hang at its end: measured with two versions of Node, it does not. An idle connection closes at once as before; with a request still under way the end came after 4.3 seconds, before after 3.3.
