# Side-Effects Review — A Longer Wait for the Answer to an Offered Run

**Version / slug:** `group-peer-offer-wait`
**Change class:** correction — corrects: observed: on 19 December 2026 a test run offered to another machine was given up after 10 seconds and had to be offered again two and a quarter minutes later — surface: the test line that shares runs between machines

## What this change holds

From 17 to 23 December 2 of 350 runs offered to the M5 were given up after 10 seconds without an answer: one was running all the same, the other had to be offered again and lost two and a quarter minutes; a third was answered after 10.8 seconds.
The coordinator waits 45 seconds for the answer to an offered run; every other question keeps its 10 seconds.
Left out: the second half of #4142, a two-minute grace for an old load report, because main decides on purpose that a report older than 60 seconds never counts as room; and any new setting.

First written in pull request #4142 (ea604f677c, CMT-2082). This change carries half of it onto the code of today.

## Decision points

None is added. What counts as an accepted, refused or unanswered offer stays the same; only the moment at which silence counts as "unanswered" moves.

## Over-block and under-block

A machine that never answers is found out after 45 seconds instead of 10. In that time the coordinator offers nothing else, because it hands out runs one after another. That happened twice in 350 offers. Results of runs already going are read by a separate loop and still come in, and a machine that is down refuses at once. Of the 348 accepted offers half were answered within 1.2 seconds and 95 of 100 within 2.6 seconds.

## Failure modes

It is not proven that the lost run of 19 December would have been accepted with more time: the other machine later said it did not know the run. The run of 18 December was accepted for certain, because its result came in.

## Self-action

No new timer, retry or loop. One existing limit is longer for one request.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The wait still ends by itself.

## Signal vs authority

Unchanged.

## Multi-machine posture

Only the coordinator's side changes. A coordinator with it works with machines without it, and the other way round. It takes effect when the coordinator is updated.

## Team posture

There is no new public surface, permission or data transfer.

## Rollback cost

Reinstall the previous version. Nothing is stored.

## Seen before

- **Searched:** the history of the offer code and of the load rule, pull request #4142 and those after it, and the coordinator's own log.
- **Found:** #4144 gave each machine a setting to take work while its load is high or unknown, and a test on main holds that a load report older than 60 seconds never counts as room.
- **Differs:** both concern the load report. Neither changes how long an offer waits.

## Constitutional review

The review of 111 standards, run once on 23 December 2026, raised Rule 57: why 45 seconds, and whether later offers are refused. The number is about four times the slowest answer that was measured, 10.8 seconds, and the one the original proposed. Nothing is refused after it: the offer is only noted as unanswered, the coordinator keeps asking for that run, and its result counts when it comes, as on 18 December. No meaning is weighed here, so there is no judgment to hand over.

## Second-pass review

**simplestRobustRoute** Outcome: a run that another machine is accepting is not given up. Failure prevented: a second offer and the minutes until then. The simpler route, one longer limit for every question, would also slow down the finding of a dead machine at every status question. Cost: one number for one request. Guards: tests at 11, 44 and 45 seconds and one that holds the 10 seconds of the status question.

**Reviewer:** the Ladder Operations session (echo-ladder-operations, not the author) read draft 82feb240 on 23 December 2026 and passed it. After that reading only this line and one sentence in the over-block section were added.
