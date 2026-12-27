<!-- bump: patch -->
## What Changed

The run of main at the code host tests every file once: unit, integration and end to end tests each run their own full configuration in three parts. 126 unit files that were left out there run again. Node 24 is tested once a day in a separate workflow.

## What to Tell Your User

Nothing. This is about our own test runs.

## Summary of New Capabilities

None.

## Evidence

Counted from 30 runs of main at the code host and the file lists of run 52053037524. A trial on the same free machines ran every file of the three kinds once: 113,573 cases passed, in about 106 machine minutes, against about 454 for one run of main today. One case was red in two of three trial runs, always the same one (tests/unit/dead-job-pane-cleanup.test.ts); its cause is known and its repair, S1701, is on its way. The trial had ten parts with the kinds mixed, so the minutes of these nine jobs are first known from the first run on main.
