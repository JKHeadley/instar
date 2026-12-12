
<!-- bump: patch -->
## What Changed
Two articles in the standards registry said a signed delivery probe ran between every pair of machines every 30 minutes on the originating fleet. It does not: it is scheduled on one machine, runs only while that machine leads, and last ran on 29 November 2026 (UTC) with 35 failures in a row. Six lines now say so, keep the existing countdown (19 April 2027), and name the first outcome that will be covered by a real recurring probe.

The Building family review is recorded afresh against the corrected text. No behaviour changes.

## Why
A standard that says a check is running when it is not hides the gap it was written to close. The correction was approved on 30 November and never reached main. One of the six lines differs from the approved text in four listed places, and the owner reviews it afresh.

## What to Tell Your User
Nothing changes in how I behave. One of my written standards claimed a recurring delivery check that was not actually running on the machines it named; it now says that plainly, with a date by which the gap must be closed.

## Summary of New Capabilities
No new capability. Registry text only.

## Evidence
No test, build or suite was run by the author. On the tree after the change: `generate-standards-hierarchy --check` reports clean with 53 relations; `lint-documented-only-countdown` reports clean with 6 article countdowns and 39 sub-obligation countdowns; `lint-registry-insertion-placement`, `lint-registry-tree-parentage`, `lint-standard-code-backreference` and `lint-no-direct-standards-registry-path` report clean; `standards-coverage` reads 110 articles with every family's review current. Read on 12 December 2026: the schedule file is present on one machine and absent on three others; that machine's state file gives the last run as 2026-11-29 02:06 UTC, a failure, 35 in a row.
