# Side-Effects Review — Group: three tests give a newly written program time to start

**Version / slug:** `group-first-launch-waits`

**Change class:** correction — corrects: observed: three tests failed on the Studio on 20 December because each allowed a newly written program a short fixed time to start and answer — surface: one test launches the program once beforehand and all three use the shared load-scaled wait within a stated test limit

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| the adapter suite's end-to-end test, the tunnel program's path test and the command guard's landing-gate test | first-launch-waits.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority
No authority added.

## Multi-machine posture
Machine-local by design, as before.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the history of the three tests, the record of past full runs, the Studio's screen receipts, and the comments in the two product files
- **Found:** 2026-11-10 commit 750d44847a (the adapter test was added with its 5 s wait); 2026-12-08 #4426 (the tunnel test was added with its 10 s waits, and the product got a 60 s limit for this launch); 2026-12-20 (a check of main failed on the adapter test and the guard test, a screen of another change on the tunnel test); 2026-12-20 #4853 (took the guard's 4 s lookup budget out of the guard test and kept the test's own 5 s limit)
- **Differs:** this is the first change to these three limits; #4853 changed another clock in the guard test

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
