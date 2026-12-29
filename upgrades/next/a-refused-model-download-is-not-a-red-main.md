# A refused model download is reported as not tested, not as a red main

## What Changed

A run of main that ended before its first test because the test model could not be downloaded is reported as not tested, not as red.

## What to Tell Your User

If a check of the newest version could not run because a file it needs was refused by its host, I now say that it was not tested, and no longer that something is broken.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Read against the real run 52406402351: the failed part has one error note, the general end of the process, and the refusal stands on a line of its own. On the unchanged code the three new cases fail.
