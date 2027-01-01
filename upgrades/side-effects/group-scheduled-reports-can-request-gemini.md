- **Harm:** A job file could name Gemini through Antigravity, but the scheduler ignored that choice. A reviewer could not compare the requested model with the selection in the run log or grade the full answer from job history.
- **Smallest change:** Read the explicit choice before the benchmark rules. Use the existing Antigravity launch checks, save the answer locally and link it to the run. Let a separate session record its judgment.
- **Left out on purpose:** No job file changes here. Benchmark selection and Codex choices stay inactive. The person or agent choosing the first report must check its inputs. The scheduler cannot tell who wrote a file. The live comparison and review of the first reports remain separate.

# Side-Effects Review — Group: a scheduled report can request Gemini and keep its answer for review

**Version / slug:** `group-scheduled-reports-can-request-gemini`

**Change class:** capability — ladder: entry: frameworks.antigravityCli

## Summary of the change

The scheduler distinguishes a manual choice from a benchmark choice. History records the request, the engine used and available evidence from the run. A separate session can grade a saved answer.

## Composition

The single member is upgrades/side-effects/scheduled-reports-can-request-gemini.md, with its plain record upgrades/side-effects/scheduled-reports-can-request-gemini.eli16.md and its release fragment upgrades/next/scheduled-reports-can-request-gemini.md.

## Decision-point inventory

The manual route requires an enabled Antigravity engine, a model and an unrestricted tool list. A recognized refusal before launch leads to one start with the usual settings. If that start fails too, the existing handling of a failed start applies.

## 1. Over-block

Missing evidence can leave a useful report ungraded. A revision without a reason is refused.

## 2. Under-block

The scheduler cannot tell who wrote a file, so it does not check that a job reads only files the agent wrote. Whoever chooses the job names its files, and a second session reads them before the first run. Both engines failing to start is recorded without the engine that was asked for.

## 3. Level-of-abstraction fit

Simplest sound route: No new engine check, store or service was added: the launch uses the existing Antigravity checks and the record extends the existing job history. Waiting for the benchmark route was the simpler choice; it would leave no way to try a single report. The scheduler knows the usual model. The launcher sees the result before cleanup. The history service has the run identity needed to check a grade.

## Framework generality

Only Antigravity gets this manual route, for a first trial in which every run is read. Other engines keep the benchmark route, which treats all engines alike and is not changed.

## 4. Signal and authority

The server looks up the running reviewer by session identity. The writer cannot grade its own run. Only the original reviewer name can revise the grade, and a revision says why. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The reviewer records a verdict, certainty, a rule and its version. The server supplies the reviewer name and time. A grade does not change the schedule or select an engine.

## 5. Interactions

Existing sign-in, quota and credit controls still apply. A run of a job that asked for Gemini counts as failed when it reaches its limit after starting, and is not started again by itself. The next scheduled run is placed afresh: Gemini if an account has room, otherwise the usual engine.

## 6. External surfaces

GET /jobs/history accepts a framework filter. POST /jobs/history/:runId/grade records a judgment. The local run record links to the answer and carries the latest grade.

## 7. Multi-machine posture

The computer that runs the job keeps its answer and grade history locally. The file viewer refuses both paths and Git ignores them.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A reviewer can distinguish the requested model from the recorded selection and assess a saved answer. Without the change, 22 planned cases fail. The scheduler ignores the manual choice and lacks the expected fallback reasons and model lookup. A normal exit can hide an empty, denied or unreadable result. History lacks the saved answer, measured usage, grades, engine filter and legacy prompt fingerprint. The file viewer and Git lack the new exclusions.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The fallback makes at most one additional launch request. Saving an answer or revising a grade starts no job.

## Evidence pointers

tests/e2e/job-run-history-lifecycle.test.ts, tests/integration/job-launch-history.test.ts, tests/unit/JobRunHistory.test.ts, tests/unit/file-routes-never-served-jev-circles-excerpts.test.ts, tests/unit/repo-gitignore-machine-local-paths.test.ts, tests/unit/scheduler/JobScheduler.agentmd-dispatch.test.ts and tests/unit/scheduler/JobScheduler.run-record.test.ts. Without the change, 22 planned cases fail. The scheduler ignores the manual choice and lacks the expected fallback reasons and model lookup. A normal exit can hide an empty, denied or unreadable result. History lacks the saved answer, measured usage, grades, engine filter and legacy prompt fingerprint. The file viewer and Git lack the new exclusions.

## Seen before

- **Searched:** The job loader, dispatch decision, Antigravity completion handler and run history.
- **Found:** The loader already accepts a framework and model together. The launcher already checks placement.
- **Difference:** The scheduler now acts on a manual Antigravity choice and links the result to its history.

## Constitution check

The check was run on this record on 1 January 2027, against 113 standards. It named nine points; all are answered here.

- **A reason with a line break was refused.** Right, and changed in the code. Line breaks in the reason of a revised grade now become spaces, and the grade is stored.
- **The simplest route was not stated.** Right, and changed. Section 3 now names the simpler choice and why it was not taken.
- **A restricted tool list excludes some harmless reports.** The reason was missing and now stands in the record: Antigravity cannot apply a tool list, so starting such a job there would drop its limits. The job is not stopped; it runs on its usual engine.
- **Only one further start.** Kept, and now said in full. The one start belongs to this rule alone. If the usual engine fails to start, the handling of failed starts that exists today applies.
- **Only Antigravity has the by-hand choice.** Right for this trial. The other engines have the benchmark route, which treats all engines alike and is not changed.
- **A second session must remember to read the inputs of the first report.** Right. The program cannot see who wrote a file, and the record says so. For the first report the files were named and read by a second session before this change was sealed.
- **The reviewer is matched by name.** Right, and chosen: a session keeps its name when its identity changes. The name comes from the running session that the server matched, never from the request. Every earlier grade stays readable, so a replaced one can be seen.
- **Answers and grades stay on one computer.** Right. They stay beside the job history of that computer, which is kept the same way today. The full answers are not copied, because they may hold private text.
- **The first grade needs no reason in words.** Kept. It must name the rule it applied and the version of that rule, and with the saved answer that can be checked again.

## Second-pass review

**Reviewer:** Instar Benchmark, a session that did not write the change, read the whole difference in the source files, the names of the test cases and section 5.2a of the job routing design on 1 January 2027.
**Verdict:** PASS on the code, on head 3416497ee86d031a2ddae50893f29273f767b88e. After that the base, one code comment and the design texts changed, and line breaks in the reason of a revised grade became spaces. The reviewer read that last change too, and the verdict holds with it.

1. The by-hand choice, the engine that ran and the model label of the run log are recorded apart.
2. An empty, denied or unreadable result counts as failed for a job that chose Antigravity by hand, even after a normal exit.
3. Only a session that did not write the answer can grade it, and a revision keeps the earlier grade.
4. The reviewer ran no tests. The runs are named under the evidence.
