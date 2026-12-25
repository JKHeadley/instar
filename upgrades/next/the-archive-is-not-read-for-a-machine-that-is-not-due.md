# The archive of finished work is no longer read for a machine that is not due

## What Changed

Your agent read a large file again and again although nothing was due. It now looks into a small one first.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The slow-call log of a running server showed these readings, and one full reading was timed on a copy of an archive: most of the time goes into parsing and checking, not into the file. For each reachable machine about 116 of 120 readings an hour are no longer needed. That number is calculated from the intervals, not yet measured in use. Tests: while a machine is not due the archive is not opened, counted by its exact path; when it is due everything goes on as before; if the small file is missing, damaged or names only another machine, the waiting time inside the archive still counts; a damaged archive still stops the visit before anything is requested.
