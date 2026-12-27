# When main is red at GitHub, the files it names are tested here at once

## What Changed

The test line reads every five minutes how the GitHub run of main ended. If it is red, the named test files run on our own machine on the newest main.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The new checks run the real service with a made-up answer from GitHub: the named files start one short check on the newest main; a pass gives one message and no hold; a fail leads to the full check that can hold main, as before; an unclear answer gives a message and never counts as green. All 145 test files of tests/unit/localVerify ran green on the final code of the two changes together (S1657 and S1661). 102 of them name none of the changed files and are therefore not in the short list of this record; the complete run before the landing holds them again. Cancelled and running runs are no answer. An unreadable answer changes nothing and is written to the log after three in a row. The same files are told once a day while GitHub stays red, also over a restart and on later commits. What is over a limit is named in the message. If the check cannot begin within fifteen minutes that is told, and it counts as unknown.
