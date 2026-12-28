# The check of old files for keys reaches new files first and leaves no folder waiting

## What Changed

The check of session records and logs for keys takes the files written last first, and with the other half of its amount those that have waited longest. It stops when the amount is used.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Nothing was measured for this record. The status shows after the installation how much is left, from pass to pass. Five cases with made-up files fail on the state before: a new file behind a large backlog is cleaned in the first pass; an old file is reached although new ones alone would fill the pass; a pass that has used its amount opens no more files, counts the rest as not checked, and the next passes finish it; a file with a line too long to check is opened once and stays counted as not checked; and a folder that waits after a failed read keeps how far its files were checked.
