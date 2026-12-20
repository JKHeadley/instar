<!-- bump: patch -->

## What Changed

While the coordinator repeats a failed check of the main branch, it can offer one unrelated change already in the queue to the reserved test machine. The machine runs the full tests against the current main branch. A known repair takes priority.

## What to Tell Your User

If the first check fails, one waiting change can still be tested while the coordinator checks again. A repair that arrives after testing starts may have to wait for that machine to finish. The rules for merging stay the same.

## Summary of New Capabilities

The queue can use one idle test machine during a confirmation check. It records the offer before sending it and cannot repeat it after a lost reply or restart.
