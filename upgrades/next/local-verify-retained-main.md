## What Changed

When the main branch recovers, Local Verify can offer a passing change for merge while a routine check of that same revision continues.

## What to Tell Your User

When the main branch recovers, Local Verify can offer a passing change for merge while a routine check of that same revision continues.

## Summary of New Capabilities

Recovery wakes the existing handoff. The only permitted overlap is a single local routine main check of the exact tested revision. The coordinator checks the live base again after asynchronous reads. If the check ends before handoff, the coordinator keeps the pass for one idle attempt. An operator pause preserves the pass unless a newer request or result takes its place.

## Evidence

The private TypeScript build and 26 selected unit, HTTP and lifecycle cases passed across three files. The tests cover an operator hold during the last read, its release, a newer request, lease turnover and a landing that leaves both clocks owing the successor. Combined screening, mock Pi and full verification require separate evidence.
