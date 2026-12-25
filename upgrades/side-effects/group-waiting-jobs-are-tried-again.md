# Waiting jobs are tried again when the memory is free: side effects

**Change class:** correction — corrects: fb-5499525b-e1e6-400a-900a-a9a6b11d2037 — surface: scheduled jobs that had to wait start once there is room

Tier 1. Files: src/scheduler/JobScheduler.ts, tests/unit/JobScheduler-reaper.test.ts, upgrades/next/waiting-jobs-are-tried-again.md (release note).

- **Harm removed.** A report of 23 December 2026: "Queued jobs are not retried when memory pressure clears; drain only fires right after a job ends, when pressure is highest." One report. The cause is read in the code; how often it happens was not counted.
- **Smallest change.** One call of processQueue in the check that already runs every five minutes.
- **Left out on purpose.** A job that never reached the queue because memory was short at its own time has its own retries; that path is not touched, and a second report of 21 December about it is not claimed here. No new timer and no new setting.

## Review

- **Over-block and under-block.** Nothing is blocked more or less. The same limits decide: paused, parallel jobs, memory and quota.
- **How many start.** At most one per check. When it ends, the queue is tried again as before.
- **Second start of the same job.** Not possible through this call: the job leaves the queue when it is tried, an attempt under way stops a second one, and a job with a live session is refused.
- **The stall line.** It is judged before the attempt, so it still means that nothing started for longer than the longest job time.
- **Standby machine and pause.** The check returns before the call when the machine is a standby, the scheduler is stopped or jobs are paused.
- **Jobs that wait for room for another reason.** They are tried every 15 seconds already; one more attempt every five minutes passes the same gate.
- **Layer and authority.** See docs/signal-vs-authority.md. No new decision and no new authority.
- **Interactions.** An error in the attempt is caught by the check and logged.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: each machine has its own queue, and the claim across machines is taken as before at the start.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.

## Seen before

- **Searched:** every call of processQueue, the stall check and the poll for jobs that wait for room.
- **Found:** the poll for room tries again every 15 seconds, but only for jobs marked as waiting for that reason.
- **Differs:** an ordinary waiting job has no such mark and so had no timer.

## Constitution check

One run on the text and the first test, 112 standards, five findings.

- **Bug-Fix Evidence Bar.** Right: the first test called the check by hand. The test now runs through the scheduler's own five-minute timer.
- **No Unbounded Loops, and No Unbounded Self-Action.** Under lasting pressure the attempt asks the memory gate once per five minutes and starts nothing. The test now shows three such rounds. The queue holds at most 50 jobs, and the stall line is written once.
- **Judgment Within Floors.** One job per check is what every call of processQueue does today. When that job ends, the next is tried at once. If several places are free, the others can wait five minutes longer; that is better than waiting without an end, and it keeps a machine that was just short of memory from starting several jobs together.
- **Always a Multi-Machine Entity.** The queue is in the memory of the machine that holds the scheduler, as before. If another machine takes over, its own check for missed jobs applies. This change does not alter that.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
