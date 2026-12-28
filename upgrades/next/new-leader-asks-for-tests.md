<!-- bump: patch -->
## What Changed

After a start or a takeover the green-PR watcher looks 30 seconds after the test service is attached and acts a minute later, with one more look when a waiting change reaches its five minutes, and another a minute later while a landing is under way. It asks for a test also when `main` is suspect without a named red head, except before that state is loaded. For a change it has not seen before, the five minutes count from the time GitHub gives for its last update. The list query asks GitHub for one more field, `updatedAt`. All later rounds are as before.

## What to Tell Your User

Nothing. This concerns only machines that test and land changes to Instar.

## Summary of New Capabilities

A machine that has just taken the lead asks for the test of a waiting change by itself, usually within two minutes.

## Evidence

- The change: 871 of 871 cases pass in 31 files, 0 skipped (our Linux machine, result firstround6G).
- The change: 387 of 387 cases pass in 6 files, 0 skipped.
- Damaged on purpose (the new cases on the old program): 285 of 300 cases pass, exactly 15 fail (our Linux machine, result firstround6R).
