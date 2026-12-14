# A run on another machine shows how far it has got

## What this change is

Instar's test line can hand a test run to another machine. The machine that hands it out, the coordinator, asks the other machine every minute how the run is going, and the answer says whether it is still running, how many test files have finished and which kinds of tests are running now. Until now that answer was only used to decide whether to give up on the run, and then thrown away. The test line's status page showed only that the other machine had accepted the run. So a session reading the status could not tell a run that was going well from one that had gone silent, and on 14 December 2026 a group of changes waited 23 minutes for that reason.

## What already exists

The status page already lists every run that is out on another machine, with its machine, when it was sent and whether it was accepted. The minute-by-minute question and its answer already exist.

## What is new

The coordinator keeps the last answer for each run and shows it on that run's line: when the other machine last answered, what it said, how many files have finished, when the last one finished, and the kinds of tests running. When the run ends, its line and the kept answer go away.

## Safeguards

Nothing reads these new fields to make a decision; they are shown only. The answer is at most a minute old. A badly formed answer from the other machine shows as empty instead of causing an error.

## What a reader needs to decide

Whether showing this answer is enough for a session to tell a running run from a stuck one, and that nothing else uses it.
