<!-- bump: patch -->
## What Changed

A machine that has just taken the lead of the test line reads the list of Local Verify results of a version on GitHub before it asks for its test. If the newest finished result is a failed test run, it does not ask, also after its own check of main has turned green. The log names it: verify-not-requested.

## What to Tell Your User

Nothing. This concerns only machines that test and land changes to Instar.

## Summary of New Capabilities

None; a machine that takes the lead no longer repeats tests that have already failed.

## Evidence

- The change: 21,879 of 21,885 cases pass in 224 files, 6 skipped.
- The change: 1,217 of 1,222 cases pass in 24 files, 5 skipped.
- The change: 172 of 172 cases pass in 3 files, 0 skipped.
- Damaged on purpose (the new cases on the old program): 169 of 172 cases pass, exactly 3 fail (our Linux machine, result oldredknown2R).
