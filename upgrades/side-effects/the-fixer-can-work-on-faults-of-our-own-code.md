# The fixer can work on faults of our own code: side effects

**Change class:** capability — ladder: not applicable: a second source of work for the feedback executor, faults that this server’s own code reported, no development gate, one setting names the source and it stays the reports until a person changes it

Tier 1. Runtime file: src/feedback-factory/execute/ownFaults.ts (new), src/feedback-factory/execute/FeedbackExecutorService.ts, src/feedback-factory/execute/buildFeedbackExecutor.ts, src/feedback-factory/execute/executePolicy.ts, src/feedback-factory/execute/executorPorts.ts, src/feedback-factory/execute/publishEvidence.ts, src/feedback-factory/triage/FeedbackTriageService.ts, src/feedback-factory/triage/FeedbackTriageStore.ts, src/monitoring/DegradationReporter.ts, src/core/types.ts, docs/specs/feedback-triage-and-execution.md. Test file: tests/unit/feedback-factory/own-faults.test.ts, tests/unit/feedback-factory/execute-own-faults.test.ts, tests/unit/feedback-factory/execute-github-runtime.test.ts, tests/unit/feedback-factory/execute-units.test.ts, tests/unit/feedback-factory/execute-wiring.test.ts, tests/integration/feedback-execute-routes.test.ts.

- **Harm removed.** The fixer could only be given reports, and a report is text from outside. A fault that the server itself notices in its own code reached the fixer only as such a text, mixed with other reports, and nothing in it proves where it came from. So a safe first trial of the fixer had no work it could be given. Seen in the code on 26 December 2026.
- **Smallest change.** One setting chooses the source: sorted reports, as before, or faults of our own code. For the second the server writes down, at the moment its own code reports a fault, facts. The fault record keeps the file, function, error code, version and time, plus a keyed hash of the fault name and a checksum. It stores no message text. The fixer may take such a fault only when it was seen in two different hours, last within a day, and the file is unchanged on main since.
- **Left out on purpose.** The default, the daily limit, the approvals, the stops, the sandbox, the independent review and every rule for work from reports. Two texts change for reports too: the pull request and the release note no longer say more about the review than is true. Nothing starts by this change.
- **Over-block and under-block.** Over-block and under-block: a fault that cannot be compared with main, or whose function has no name, waits, even if it is real.
- **Failure.** If the record cannot be written, the report of the fault goes on as before. If git gives no answer, the fault waits and the status counts it as not compared. If the frozen evidence is missing or altered, the attempt stops and a merge that was ordered is taken back.
- **Does the server wait?** No wait is added. With the new source chosen, each tick asks git about faults that passed the time bar; with a daily limit of zero that happens once an hour.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine of an agent writes its own record and works only from it. The machine that owns the queue starts work, as before. The machines do not share the fault table. When the fixer takes a case, its work and review can include the file, function and fault details.
- **External surfaces.** The status route of the fixer says in one sentence why faults are or are not taken, with counts. No page, button or message is added.
- **Rollback.** Set `feedbackFactory.execute.source` to `reports`, or leave it out; the next tick follows it. Reverting the commit leaves one table that nobody reads.
- LIVE: recording is on with the installation; working on own faults waits for its setting and for a daily limit above zero, because it would use a model and open changes; Feedback Reports sets both after the first watched check of the ordinary reports

## Seen before

- **Searched:** every use of the summary, the brief, the evidence, the notes and an earlier review in the fixer, every place that writes to a pull request, and the ways a report enters the server.
- **Limit:** a fault seen in two different hours comes back. That does not prove that it can be reproduced, so the test that fails on the old code stays required.
- **Limit:** different faults that one function reports with the same code count as one.
- **Limit:** only the file that the fault names is compared. A repair in another file is not noticed, and the item is still taken.
- **Limit:** a fault reported from a function without a name is not recorded, or waits because it cannot be compared.
- **Limit:** one line an hour is written for each place, not every sighting. Lines older than 30 days are not read any more; they are not removed.
- **Limit:** an item that is held shows only in the status of the fixer. Nobody is sent a message about it.
- **Also changed:** in every pull request of the fixer the sentence about who lets it merge now names the independent reviewers beside the repository owner, where that way is on. The way itself was there before.

## Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named 8 points; all are answered here.

- **Judgment Within Floors, two hours and the past day:** right that a real fault can fall outside. Nothing is lost by it: such a fault stays on record, the status counts it with its reason, and a report about it goes its ordinary way. This first source is meant to give the fixer few and certain cases, chosen before any model is asked.
- **Judgment Within Floors, a changed file:** a file that changed may be repaired already, and then no failing test can be built and a start is used up for nothing. The fault is taken again as soon as it is seen on a release with the new file.
- **Judgment Within Floors, 30 days:** the quiet time after a release is the one the fixer already uses for every fix. For the record it only bounds what is read at each look.
- **Structure Decides Alone Only on an Exact Match:** right, two faults of one function with one code count as one. Counting them never proves anything: the failing test on the old code decides, and without it nothing is published. The record names this limit.
- **Boundaries Come From Governance, Not Self-Declaration:** a function without a name has only a line number, and that moves with every release, so two sightings could not be told to be the same place. The record names this limit.
- **Always a Multi-Machine Entity:** the origin is proven only on the machine whose own code reported the fault. Taking lines from another machine would need a proof of their origin on the way. Every machine keeps its record, and the owner of the queue works from its own.
- **Maturation Path:** the setting stays on reports until one watched tick at limit zero has been read. The first case is one kind of fault, and an open pull request blocks the next one.
- **No Deferrals:** the switch and the first real case have an owner and stand in the work record of this change: the project that owns the reports makes the watched tick after the installation.

## Framework generality

It is about where the automatic fixer gets its work from, and about what it may be told and may publish.
