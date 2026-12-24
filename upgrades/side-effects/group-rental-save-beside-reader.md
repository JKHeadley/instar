# Side-Effects Review — Save a Rented Half Beside a Reader

**Version / slug:** `group-rental-save-beside-reader`
**Change class:** correction — corrects: observed: one paired verification of 6,863 green test files lost its answer because a reader held the results file — surface: local verification of ordered changes

## What this change holds

One paired run on 23 December finished both halves without a failure and lost its answer, because our own progress query held the results file; that cost one more full run of about 13 minutes and the second change's landing time.
Open the results file in SQLite's write-ahead mode, in which a reader does not stop a save.
Left out: a longer wait (it would freeze the peer's server for that time), a retry loop, a second store for the guest's answer, any change to the booking, the join, the signature or the owner file.

## Decision points

None is added or changed. The same checks accept or refuse an answer. Only the moment at which the file can be written changes.

## Over-block and under-block

A missing file is still refused and a red file still makes the run red; both were replayed on the real halves. A second writer still waits and is then refused, as before.

## Failure modes

The switch needs one moment without another connection. If a reader is inside at that moment the file works on in its old mode and switches at the next opening. That one opening then takes about five seconds, measured on the peer's own file of 121 MB; without a reader the switch takes a millisecond. Only the busy answer is tolerated; any other error still stops the opening.
The read-only checks that never wait were tried with a writer inside, with a reader inside, after a clean close without side files, and after a killed writer.
After a killed writer the newest rows can stand in the file ending in -wal. A copy of the main file alone would miss them. The state registry now names both side files.

## Self-action

No new timer, retry, loop or server.

## Class-Closure Declaration

The class is an observer that can stop the work it observes. The mode removes it for every reader of this file, not only for the query that did it.

## Signal vs authority

Reading stays reading. It no longer has the power to refuse a save.

## Multi-machine posture

The file is local to the peer. Only its verifier version changes, so the coordinator and both workers are updated together before the next paired run.

## Team posture

There is no new public surface, permission or data transfer.

## Rollback cost

Reinstall the previous version after active work ends. The previous version opens a file in the new mode without conversion.

## Constitutional review

The review of 111 standards, run once on 23 December 2026, raised Rule 116: the route field below did not name the outcome, the failure prevented and the cost. It does now.

## Second-pass review

**simplestRobustRoute** Outcome: a finished run keeps its answer while someone reads the file. Failure prevented: the one seen on 23 December. The simpler route, a rule that nobody reads the file during a run, is in force already, but it holds only as long as every reader remembers it. A longer wait would freeze the server and still lose against a reader that stays for minutes. Cost: one mode setting, two side files while the file is open. Guards: the unchanged checks of the answer, a test with a reader inside, and the full disk sync that stays switched on.

**Reviewer:** the Ladder Operations session (echo-ladder-operations, not the author) read draft 1ac722d0 on 23 December 2026 and passed it. Only this line changed after that reading.
