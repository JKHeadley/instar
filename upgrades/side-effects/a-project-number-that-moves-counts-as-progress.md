# A project's own number that moves counts as progress: side effects

**Change class:** correction — corrects: observed: a project whose step is measured by a number was noted as stalled at every look, because only pull requests, test runs and the evidence of waits were read — surface: the look at the end of a turn that decides whether an open step moved

Tier 1. Runtime file: src/core/MomentumCaptureService.ts, src/server/ProjectMetricsService.ts, src/server/projectMomentumMetricCheck.ts, src/server/projectMomentumCaptureRuntime.ts, src/server/projectMomentumRuntime.ts, src/data/awareness/project-metrics.md. Test file: tests/unit/ProjectMetricsService.test.ts, tests/unit/project-momentum-wiring.test.ts, tests/e2e/project-momentum-alive.test.ts.

- **Harm removed.** A project whose open step is measured by a number could never show progress. The look knew pull requests, test runs and the evidence of waits, and nothing else. In a check of one day, 29 December 2026, one such project had 108 looks that said “stalled” and none that said “progress”. A count that rose would have changed nothing.
- **Smallest change.** The project's numbers are measured and stored already. The look now reads the best value so far of each number that belongs to the step, and counts a better one once.
- **Left out on purpose.** What finishes a step stays as it is, and so do waits, holds, the pauses of the owner and the limits on nudges. Pull requests and test runs are judged as before.
- **Over-block and under-block.** Over-block and under-block: when a number counts as progress.
- **Failure.** If the numbers cannot be read, the look goes on without them and judges the step by its other sources, exactly as before. It never turns a clear “stalled” into “could not check”.
- **Does the server wait?** Nobody waits. The look reads numbers that are stored on this machine already. No program is started, no model is asked and no other machine is called.
- **Layer and authority.** It gives no new authority. It finishes no step, passes no wait and lifts no hold. It can only turn “stalled” into “progress” for a step that is open and free. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A number is measured on one machine, the one that has its file and programs. When another machine makes the look, it has no number there and judges the step by its other sources, as before. Nothing new travels between machines.
- **External surfaces.** The look at the end of a turn, and the comparison that decides whether a nudged turn was a productive one.
- **Rollback.** Reverting the commit takes the marks away. The old values left in the record are dropped at the next look, because they belong to no source.
- LIVE: on with the installation

## Seen before

- **A better number:** the turn counts as progress of the step the number belongs to, once.
- **The same number again, also after a restart:** no progress.
- **A worse number, an older sample, or a reading that was too old when it was made:** no progress. When the same high count comes back afterwards, it does not count a second time.
- **Another definition or another version of the program that measures:** a new start. The first reading is the start and not progress.
- **More than the step asks for:** nothing more counts for this step.
- **No number, or one that is measured on another machine:** everything is as before.
- **Limit:** a number says that something moved, not who moved it.
- **What the owner has to do:** nothing.

## Constitution check

One completed run on the record on 31 December 2026 at 13:17 Pacific, 113 standards, 3 possible points, all answered here:

- **The numbers stay on the machine that measures (Always a Multi-Machine Entity):** right as a limit, and it stands in this record. The look at the end of a turn runs on the machine where the session works, and the file, the programs and what they read belong on one machine. The other machines get the finished view of a project and not its single readings, so they cannot tell a new best value from an old one. On such a machine a step reads exactly as it did before this change. Nothing new is stopped or asked there.
- **A better number may have another cause (Verify the State, Not Its Symbol):** right, and named as a limit. For the question whether a nudged turn was a productive one, the better value alone is not enough: the time of the source must also lie inside that turn, by the rule that already holds for pull requests. Otherwise the answer stays “order unknown” and the ordinary pace goes on. The step itself is finished only by its own check.
- **A recovery after a fall does not count (Judgment Within Floors):** on purpose, for this look only. A sample that is older than the last one looks exactly like a fall, and its return would count the same work twice. The pause between nudges is judged elsewhere: it compares with the value at the time of the last nudge, so a recovery counts there. This change adds no stop and no question. It can only turn “stalled” into “progress”.

## Framework generality

Project Momentum looks at the end of every turn whether an open step of a project moved. If nothing moved and nothing is waiting, it notes a stall, and the project session gets a nudge.
