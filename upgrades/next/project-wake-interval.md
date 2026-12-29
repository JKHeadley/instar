# Show the same wake interval that the project scheduler uses

## What Changed

Compute the observation once in the dashboard worker and use the same timing calculation as the scheduler.

## What to Tell Your User

The project list now uses the same pause between checks as the scheduler. If it cannot verify the time, it says so.

## Summary of New Capabilities

The existing project list distinguishes unknown timing from a known absence of a deadline.

## Evidence

On a Mac mini, preparing 30 project rows took about 0.18 milliseconds both before and after the change. The median of five alternating round medians was 0.1816 milliseconds before and 0.1832 after. Both versions made zero extra reads of project evidence. Other programs were running, especially during the first round. The trial showed no measurable difference in speed. The tests compare the scheduler with the dashboard at the time limit and just after it.
