<!-- bump: patch -->

## What Changed

The updated failure investigator holds a place before launch and spends one attempt when it opens a case. It can read local work if the combined queue times out.

## What to Tell Your User

A failed launch no longer uses one of your three investigation attempts when both machines support the new process.

## Summary of New Capabilities

Unused holds expire in thirty minutes. After three unused holds, the scheduler waits a day before reserving the case again.
