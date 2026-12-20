<!-- bump: patch -->

## What Changed

After a test command finishes, the verifier checks for leftover workers. A failed attempt to read the process list can look like a worker that is still running. The verifier now tries once more if the final list is unreadable and time remains in the same five seconds. It proceeds only when a fresh list confirms that the group is empty.

## What to Tell Your User

If a cleanup check fails, the message now helps distinguish a leftover worker from a problem reading the process list.

## Summary of New Capabilities

The verifier can recover once from a failed final observation without repeating a test.
