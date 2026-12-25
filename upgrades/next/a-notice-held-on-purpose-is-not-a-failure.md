# A notice held on purpose is not a failure

## What Changed

Notices about missed jobs that are kept in the list on purpose were taken for failed and tried again every hour. They now count as kept, with one new look per day.

## What to Tell Your User

Nothing to do. The notices stay in the attention list as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One agent, 795 such lines in one log; one job alone 110 times. With the repair it is one try per job and day. The tests give both parts this answer: no second try before 24 hours, one after. A real failure, even one whose text contains the same words, is tried again after one hour.
