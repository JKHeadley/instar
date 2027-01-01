- **Harm:** a project whose open step is measured by a number could never show progress. The look knew pull requests, test runs and the evidence of waits, and nothing else. In a check of one day, 29 December 2026, one such project had 108 looks that said “stalled” and none that said “progress”. A count that rose would have changed nothing.
- **Smallest change:** the project's numbers are measured and stored already. The look now reads the best value so far of each number that belongs to the step, and counts a better one once.
- **Left out on purpose:** what finishes a step stays as it is, and so do waits, holds, the pauses of the owner and the limits on nudges. Pull requests and test runs are judged as before.

# Side-Effects Review — Group: a project's own number that moves counts as progress

**Version / slug:** `group-a-project-number-that-moves-counts-as-progress`

**Change class:** correction — corrects: observed: a project whose step is measured by a number was noted as stalled at every look, because only pull requests, test runs and the evidence of waits were read — surface: the look at the end of a turn that decides whether an open step moved

## Summary of the change

stepMarks in ProjectMetricsService.ts gives one mark for each result number and step: the best usable reading of the present program and definition, cut off at the value of the step. stepMarkSources in projectMomentumMetricCheck.ts hands the marks and their reader to the look. linkedSources adds them to the sources of the step, and sourceProgressed says yes only to a better value.

## Composition

The single member is upgrades/side-effects/a-project-number-that-moves-counts-as-progress.md, with its plain record upgrades/side-effects/a-project-number-that-moves-counts-as-progress.eli16.md and its release fragment upgrades/next/a-project-number-that-moves-counts-as-progress.md.

## Decision-point inventory

Whether a value is better: the direction stands in the definition of the number. Whether a reading is usable: enough cases, and fresh when it was made.

## 1. Over-block

A rise between two looks on two different machines can be missed, because only the machine that measures has the number. A change of the measuring program costs one rise, since its first reading is the new start.

## 2. Under-block

A number says that the result moved, not that this session moved it. If the result improves for another reason, one nudge comes later than it could have. The step itself stays open.

## 3. Level-of-abstraction fit

Simplest sound route: the store of numbers knows definition, program and readings, so the best value is made there. Whether a step moved is decided in the one place that already decides it for pull requests.

## Framework generality

Project Momentum looks at the end of every turn whether an open step of a project moved. If nothing moved and nothing is waiting, it notes a stall, and the project session gets a nudge.

## 4. Signal and authority

It gives no new authority. It finishes no step, passes no wait and lifts no hold. It can only turn “stalled” into “progress” for a step that is open and free. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The pause between nudges already looked at the numbers of a project as a whole. That stays. Now the look itself gives the same answer for the step.

## 6. External surfaces

The look at the end of a turn, and the comparison that decides whether a nudged turn was a productive one.

## 7. Multi-machine posture

A number is measured on one machine, the one that has its file and programs. When another machine makes the look, it has no number there and judges the step by its other sources, as before. Nothing new travels between machines.

## 8. Rollback cost

Reverting the commit takes the marks away. The old values left in the record are dropped at the next look, because they belong to no source.

## Conclusion

A project that is measured by a number can show that it moves. To be looked at two days after the installation: for projects with a number on an open step, how many looks say “progress” and how many “stalled”. Counts only.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The best value is made from the stored readings every time, so a restart changes nothing. The value of the last look stands in the record that already keeps the other sources.

## Evidence pointers

tests/unit/ProjectMetricsService.test.ts, tests/unit/project-momentum-wiring.test.ts, tests/e2e/project-momentum-alive.test.ts. To be looked at two days after the installation: for projects with a number on an open step, how many looks say “progress” and how many “stalled”. Counts only.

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

## Second-pass review

PENDING
