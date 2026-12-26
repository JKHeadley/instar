# The report of abandoned edits names only edits

## What Changed

The report of edits that a session left behind no longer names copies in which nothing was changed.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation the next report is read once: it must hold no entry without a changed or a new file, unless the state of that copy could not be read. The tests use real git with made-up copies and the same look that the worker runs. A copy with a finished commit and one ignored file is not reported. After an edit in the same copy it is reported with one changed file. A copy whose state cannot be read stays reported. The same was tried by hand before and after the change.
