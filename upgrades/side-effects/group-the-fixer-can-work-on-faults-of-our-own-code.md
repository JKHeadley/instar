- **Harm:** the fixer could only be given reports, and a report is text from outside. A fault that the server itself notices in its own code reached the fixer only as such a text, mixed with other reports, and nothing in it proves where it came from. So a safe first trial of the fixer had no work it could be given. Seen in the code on 26 December 2026.
- **Smallest change:** one setting chooses the source: sorted reports, as before, or faults of our own code. For the second the server writes down, at the moment its own code reports a fault, facts. The fault record keeps the file, function, error code, version and time, plus a keyed hash of the fault name and a checksum. It stores no message text. The fixer may take such a fault only when it was seen in two different hours, last within a day, and the file is unchanged on main since.
- **Left out on purpose:** the default, the daily limit, the approvals, the stops, the sandbox, the independent review and every rule for work from reports. Two texts change for reports too: the pull request and the release note no longer say more about the review than is true. Nothing starts by this change.

# Side-Effects Review — Group: the fixer can work on faults of our own code

**Version / slug:** `group-the-fixer-can-work-on-faults-of-our-own-code`

**Change class:** capability — ladder: not applicable: a second source of work for the feedback executor, faults that this server’s own code reported, no development gate, one setting names the source and it stays the reports until a person changes it

## Summary of the change

DegradationReporter hands the call stack, code, name and version to one receiver. ownFaults.ts finds the place, writes one sealed line an hour, decides what may be taken, and seals the evidence for an attempt. FeedbackExecutorService.ts takes its texts from that evidence wherever it took them from the sorted report.

## Composition

The single member is upgrades/side-effects/the-fixer-can-work-on-faults-of-our-own-code.md, with its plain record upgrades/side-effects/the-fixer-can-work-on-faults-of-our-own-code.eli16.md and its release fragment upgrades/next/the-fixer-can-work-on-faults-of-our-own-code.md.

## Decision-point inventory

One: may this fault be taken? Two hours, the past day, the file unchanged; no judgement about content.

## 1. Over-block

Evidence that cannot be read stops the attempt and holds the item, also when the cause is harmless. A person can release it, and it starts again only while the fault still qualifies.

## 2. Under-block

A fault that is already repaired in another file is still taken; then no failing test can be built, and the attempt ends without a change.

## 3. Level-of-abstraction fit

Simplest sound route: the executor that already chooses, starts, stops and publishes; the record sits beside its other tables.

## Framework generality

It is about where the automatic fixer gets its work from, and about what it may be told and may publish.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The sorter does not see these items: they are not in its queue, not in its figures, and are never sorted again. A person’s pause, close or hold counts as before. A release puts an own fault straight back to work, because nobody sorts it.

## 6. External surfaces

The status route of the fixer says in one sentence why faults are or are not taken, with counts. No page, button or message is added.

## 7. Multi-machine posture

Each machine of an agent writes its own record and works only from it. The machine that owns the queue starts work, as before. The machines do not share the fault table. When the fixer takes a case, its work and review can include the file, function and fault details.

## 8. Rollback cost

Set `feedbackFactory.execute.source` to `reports`, or leave it out; the next tick follows it. Reverting the commit leaves one table that nobody reads.

## Conclusion

The fixer can be limited to faults the server noticed in its own code, on evidence that is checked before every use. Nothing starts by itself. After installation we will check that the source still reads `reports` and record the status before the first trial. The switch to own faults and the first real case are a separate step with a watched tick at limit zero.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. After a release the item waits 30 quiet days, as every fix does. Seen again by a version that holds the repair, it is held for a person.

## Evidence pointers

tests/unit/feedback-factory/own-faults.test.ts, tests/unit/feedback-factory/execute-own-faults.test.ts, tests/unit/feedback-factory/execute-github-runtime.test.ts, tests/unit/feedback-factory/execute-units.test.ts, tests/unit/feedback-factory/execute-wiring.test.ts, tests/integration/feedback-execute-routes.test.ts. After installation we will check that the source still reads `reports` and record the status before the first trial. The switch to own faults and the first real case are a separate step with a watched tick at limit zero.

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

## Second-pass review

**Reviewer:** echo-no-security-stalls and echo-identity-and-security-levels, not the author
**Verdict:** CODE PASS on 26 December 2026, carried on 27 December 2026 to head b9c2093ca0348f842b32b253741c4d0b63d8379b

- First reading on 26 December 2026, the whole difference and the tests, on head d5eaf613. Six groups of findings, all repaired.
- A comment after a failed review could quote a reviewer, and with it the name of the fault. Now it is one fixed sentence.
- The clone was made from a newer revision than the one on which the file was compared. Now it is the same one.
- Evidence that was altered after the review could still be merged. Now it is checked at the start of every tick and right before the merge order.
- A small function that only hands a report on was taken for the place of the fault. Such functions are passed over.
- After two failed reviews a release was undone at the next tick. Now a release begins afresh.
- The status called a fault ready that was held or behind another one. These have their own counts.
- Second reading: the release note claimed a review that the owner’s approval can skip. Both sentences are out, for every change of the fixer. Both readers gave their PASS, and carried it to the head above after comparing its lines and what came in from main.
- After the first long run two test cases were corrected; the program did not change. One expected a merge order after a failed review, which the program rightly refuses. The other sent a report to a test server without a store for reports; now the report is accepted, and still no fault of our own is recorded. Both readers compared the two heads and carried their PASS.
