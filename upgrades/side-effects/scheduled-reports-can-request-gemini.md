# A scheduled report can request Gemini and keep its answer for review: side effects

**Change class:** capability — ladder: entry: frameworks.antigravityCli

Tier 1. Runtime file: .gitignore, src/core/SessionManager.ts, src/core/agyCapacityWait.ts, src/scheduler/JobModelRoute.ts, src/scheduler/JobRunHistory.ts, src/scheduler/JobScheduler.ts, src/server/fileRoutes.ts, src/server/routes.ts, src/data/awareness/antigravity-cli.md, docs/specs/job-model-routing.md, docs/specs/job-model-routing.eli16.md, docs/specs/antigravity-ai-pro-lane.md and docs/specs/antigravity-ai-pro-lane.eli16.md. Test file: tests/e2e/job-run-history-lifecycle.test.ts, tests/integration/job-launch-history.test.ts, tests/unit/JobRunHistory.test.ts, tests/unit/file-routes-never-served-jev-circles-excerpts.test.ts, tests/unit/repo-gitignore-machine-local-paths.test.ts, tests/unit/scheduler/JobScheduler.agentmd-dispatch.test.ts and tests/unit/scheduler/JobScheduler.run-record.test.ts.

- **Harm removed.** A job file could name Gemini through Antigravity, but the scheduler ignored that choice. A reviewer could not compare the requested model with the selection in the run log or grade the full answer from job history.
- **Smallest change.** Read the explicit choice before the benchmark rules. Use the existing Antigravity launch checks, save the answer locally and link it to the run. Let a separate session record its judgment.
- **Left out on purpose.** No job file changes here. Benchmark selection and Codex choices stay inactive. The person or agent choosing the first report must check its inputs. The scheduler cannot tell who wrote a file. The live comparison and review of the first reports remain separate.
- **Over-block and under-block.** Antigravity cannot apply a tool list. A job with a restricted list therefore stays on its usual engine, with its limits in place, and still runs.
- **Failure.** An uncertain launch gets no automatic second start from this rule. If saving the answer fails, there is no link and the run cannot receive a grade. A restart can lose the link to a running job.
- **Does the server wait?** When the model list is missing, the scheduler waits for a shared lookup. The probe command has a default timeout of 45 seconds. A failed lookup still allows launch.
- **Layer and authority.** The server looks up the running reviewer by session identity. The writer cannot grade its own run. Only the original reviewer name can revise the grade, and a revision says why. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that runs the job keeps its answer and grade history locally. The file viewer refuses both paths and Git ignores them.
- **External surfaces.** GET /jobs/history accepts a framework filter. POST /jobs/history/:runId/grade records a judgment. The local run record links to the answer and carries the latest grade.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation. A job needs an explicit choice and an enabled engine. This change edits no job.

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

## Framework generality

Only Antigravity gets this manual route, for a first trial in which every run is read. Other engines keep the benchmark route, which treats all engines alike and is not changed.
