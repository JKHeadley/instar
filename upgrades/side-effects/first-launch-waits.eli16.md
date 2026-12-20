# Three Tests Give a Slow Start More Time

**Change class:** correction — corrects: observed: three tests failed on the Studio on 20 December because each allowed a newly written program a short fixed time to start and answer — surface: one test launches the program once beforehand and all three use the shared load-scaled wait within a stated test limit

## What this is

Three tests write a small program and start it. One covers the agent's check of a new Claude version. One covers the program behind the dashboard's link. One covers the guard that looks at commands before they run.

## What went wrong

A Mac is slow the first time it starts a newly written program, and slower still when it is busy. The tests allowed it 5 or 10 seconds. On 20 December each failed once, and we found no fault in the code.

## What changes

The tests wait longer than before. The first one also starts its program once beforehand. The second one now says at once why a start failed. Every check in the three tests stays.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the history of the three tests, the record of past full runs, the Studio's screen receipts, and the comments in the two product files
- **Found:** 2026-11-10 commit 750d44847a (the adapter test was added with its 5 s wait); 2026-12-08 #4426 (the tunnel test was added with its 10 s waits, and the product got a 60 s limit for this launch); 2026-12-20 (a check of main failed on the adapter test and the guard test, a screen of another change on the tunnel test); 2026-12-20 #4853 (took the guard's 4 s lookup budget out of the guard test and kept the test's own 5 s limit)
- **Differs:** this is the first change to these three limits; #4853 changed another clock in the guard test

## What to decide

No action is needed from the owner.
